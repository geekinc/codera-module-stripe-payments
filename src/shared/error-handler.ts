import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda'
import { error } from './response-utils'

type LambdaHandler = (event: APIGatewayProxyEvent) => Promise<APIGatewayProxyResult>

export function withErrorHandler(handler: LambdaHandler): LambdaHandler {
  return async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
    const origin = event.headers?.origin || event.headers?.Origin
    try {
      return await handler(event)
    } catch (err) {
      console.error('Lambda handler error:', err)
      return error(500, 'Internal server error', origin)
    }
  }
}
