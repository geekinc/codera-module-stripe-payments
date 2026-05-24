import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda'
import { withErrorHandler } from '../shared/error-handler'
import { success } from '../shared/response-utils'

async function handleConfig(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const origin = event.headers?.origin || event.headers?.Origin
  return success({ publishable_key: process.env.STRIPE_PUBLISHABLE_KEY }, origin)
}

export const handler = withErrorHandler(handleConfig)
