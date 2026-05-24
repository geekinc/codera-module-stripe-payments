import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda'
import Stripe from 'stripe'
import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, PutCommand, GetCommand } from '@aws-sdk/lib-dynamodb'
import { error } from '../shared/response-utils'

interface StripeEvent {
  id: string
  type: string
  created: number
  data: { object: Record<string, unknown> }
}

const secretsClient = new SecretsManagerClient({})
const ddbDocClient = DynamoDBDocumentClient.from(new DynamoDBClient({}))

let cachedSecretKey: string | null = null
let cachedWebhookSecret: string | null = null

async function getStripeSecretKey(): Promise<string> {
  if (cachedSecretKey) return cachedSecretKey
  const response = await secretsClient.send(new GetSecretValueCommand({
    SecretId: process.env.STRIPE_SECRET_KEY_ARN!,
  }))
  cachedSecretKey = response.SecretString!
  return cachedSecretKey
}

async function getWebhookSecret(): Promise<string> {
  if (cachedWebhookSecret) return cachedWebhookSecret
  const response = await secretsClient.send(new GetSecretValueCommand({
    SecretId: process.env.STRIPE_WEBHOOK_SECRET_ARN!,
  }))
  cachedWebhookSecret = response.SecretString!
  return cachedWebhookSecret
}

async function isDuplicate(stripeEventId: string): Promise<boolean> {
  const result = await ddbDocClient.send(new GetCommand({
    TableName: process.env.PAYMENT_EVENTS_TABLE!,
    Key: { PK: `EVENT#${stripeEventId}`, SK: 'METADATA' },
  }))
  return !!result.Item
}

async function storeEvent(userSub: string, stripeEvent: StripeEvent, eventType: string): Promise<void> {
  const timestamp = new Date(stripeEvent.created * 1000).toISOString()
  const tableName = process.env.PAYMENT_EVENTS_TABLE!

  await Promise.all([
    ddbDocClient.send(new PutCommand({
      TableName: tableName,
      Item: {
        PK: `USER#${userSub}`,
        SK: `EVENT#${timestamp}#${stripeEvent.id}`,
        event_type: eventType,
        stripe_event_id: stripeEvent.id,
        data: JSON.stringify(stripeEvent.data.object),
        created_at: timestamp,
      },
    })),
    ddbDocClient.send(new PutCommand({
      TableName: tableName,
      Item: {
        PK: `EVENT#${stripeEvent.id}`,
        SK: 'METADATA',
        event_type: eventType,
        user_sub: userSub,
        created_at: timestamp,
      },
    })),
  ])
}

function extractUserSub(stripeEvent: StripeEvent): string {
  const obj = stripeEvent.data.object
  const metadata = (obj.metadata ?? {}) as Record<string, string>
  if (metadata.user_sub) return metadata.user_sub

  const customer = (obj.customer as string) ?? 'unknown'
  return customer
}

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  const sigHeader = event.headers?.['Stripe-Signature'] || event.headers?.['stripe-signature']
  if (!sigHeader || !event.body) {
    return error(400, 'Missing signature or body')
  }

  let stripeEvent: StripeEvent
  try {
    const [secretKey, webhookSecret] = await Promise.all([
      getStripeSecretKey(),
      getWebhookSecret(),
    ])
    const stripe = new Stripe(secretKey)
    stripeEvent = stripe.webhooks.constructEvent(event.body, sigHeader, webhookSecret) as unknown as StripeEvent
  } catch {
    return error(400, 'Invalid webhook signature')
  }

  if (await isDuplicate(stripeEvent.id)) {
    return { statusCode: 200, body: JSON.stringify({ received: true }) }
  }

  const userSub = extractUserSub(stripeEvent)

  const handledEvents: Record<string, string> = {
    'checkout.session.completed': 'checkout_completed',
    'invoice.paid': 'invoice_paid',
    'invoice.payment_failed': 'invoice_payment_failed',
    'customer.subscription.deleted': 'subscription_deleted',
    'customer.subscription.updated': 'subscription_updated',
  }

  const eventType = handledEvents[stripeEvent.type]
  if (eventType) {
    await storeEvent(userSub, stripeEvent, eventType)
  }

  return { statusCode: 200, body: JSON.stringify({ received: true }) }
}
