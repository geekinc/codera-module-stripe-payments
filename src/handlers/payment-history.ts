import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb'
import { withErrorHandler } from '../shared/error-handler'
import { success, error } from '../shared/response-utils'

const ddbDocClient = DynamoDBDocumentClient.from(new DynamoDBClient({}))

async function handlePaymentHistory(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const origin = event.headers?.origin || event.headers?.Origin
  const claims = event.requestContext?.authorizer?.claims
  if (!claims) return error(401, 'Unauthorized', origin)

  const userSub = claims.sub as string
  const lastEvaluatedKey = event.queryStringParameters?.lastEvaluatedKey
  let exclusiveStartKey: Record<string, unknown> | undefined
  if (lastEvaluatedKey) {
    try {
      exclusiveStartKey = JSON.parse(Buffer.from(lastEvaluatedKey, 'base64').toString('utf-8'))
    } catch {
      return error(400, 'Invalid lastEvaluatedKey', origin)
    }
  }

  const result = await ddbDocClient.send(new QueryCommand({
    TableName: process.env.PAYMENT_EVENTS_TABLE!,
    KeyConditionExpression: 'PK = :pk AND begins_with(SK, :skPrefix)',
    ExpressionAttributeValues: {
      ':pk': `USER#${userSub}`,
      ':skPrefix': 'EVENT#',
    },
    ScanIndexForward: false,
    Limit: 20,
    ...(exclusiveStartKey && { ExclusiveStartKey: exclusiveStartKey }),
  }))

  const response: Record<string, unknown> = { events: result.Items ?? [] }
  if (result.LastEvaluatedKey) {
    response.next_token = Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64')
  }

  return success(response, origin)
}

export const handler = withErrorHandler(handlePaymentHistory)
