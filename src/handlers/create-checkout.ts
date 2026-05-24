import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda'
import Stripe from 'stripe'
import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb'
import { withErrorHandler } from '../shared/error-handler'
import { success, error } from '../shared/response-utils'

const secretsClient = new SecretsManagerClient({})
const ddbDocClient = DynamoDBDocumentClient.from(new DynamoDBClient({}))

let cachedSecretKey: string | null = null

async function getStripeSecretKey(): Promise<string> {
  if (cachedSecretKey) return cachedSecretKey
  const response = await secretsClient.send(new GetSecretValueCommand({
    SecretId: process.env.STRIPE_SECRET_KEY_ARN!,
  }))
  cachedSecretKey = response.SecretString!
  return cachedSecretKey
}

function parseBody(event: APIGatewayProxyEvent): Record<string, unknown> | null {
  if (!event.body) return null
  try {
    return typeof event.body === 'string' ? JSON.parse(event.body) : event.body
  } catch {
    return null
  }
}

async function handleCreateCheckout(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const origin = event.headers?.origin || event.headers?.Origin
  const body = parseBody(event)
  if (!body) return error(400, 'Request body is required', origin)

  const { price_id, success_url, cancel_url, mode } = body as {
    price_id?: string
    success_url?: string
    cancel_url?: string
    mode?: 'payment' | 'subscription'
  }

  if (!price_id || !success_url || !cancel_url) {
    return error(400, 'price_id, success_url, and cancel_url are required', origin)
  }

  const claims = event.requestContext?.authorizer?.claims
  if (!claims) return error(401, 'Unauthorized', origin)

  const customerEmail = claims.email as string
  const userSub = claims.sub as string

  const secretKey = await getStripeSecretKey()
  const stripe = new Stripe(secretKey)

  const session = await stripe.checkout.sessions.create({
    line_items: [{ price: price_id, quantity: 1 }],
    mode: mode || 'subscription',
    success_url,
    cancel_url,
    customer_email: customerEmail,
    metadata: { user_sub: userSub },
  })

  await ddbDocClient.send(new PutCommand({
    TableName: process.env.PAYMENT_EVENTS_TABLE!,
    Item: {
      PK: `USER#${userSub}`,
      SK: `CHECKOUT#${session.id}`,
      session_id: session.id,
      mode: mode || 'subscription',
      price_id,
      customer_email: customerEmail,
      created_at: new Date().toISOString(),
    },
  }))

  return success({ session_id: session.id, url: session.url }, origin)
}

export const handler = withErrorHandler(handleCreateCheckout)
