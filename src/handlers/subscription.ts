import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda'
import Stripe from 'stripe'
import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager'
import { withErrorHandler } from '../shared/error-handler'
import { success, error } from '../shared/response-utils'

type StripeClient = InstanceType<typeof Stripe>

const secretsClient = new SecretsManagerClient({})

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

async function findCustomerId(stripe: StripeClient, email: string): Promise<string | null> {
  const customers = await stripe.customers.list({ email, limit: 1 })
  return customers.data.length > 0 ? customers.data[0].id : null
}

async function handleGetSubscription(event: APIGatewayProxyEvent, stripe: StripeClient): Promise<APIGatewayProxyResult> {
  const origin = event.headers?.origin || event.headers?.Origin
  const claims = event.requestContext?.authorizer?.claims
  if (!claims) return error(401, 'Unauthorized', origin)

  const email = claims.email as string
  const customerId = await findCustomerId(stripe, email)
  if (!customerId) return success({ subscription: null }, origin)

  const subscriptions = await stripe.subscriptions.list({ customer: customerId, status: 'active', limit: 1 })
  if (subscriptions.data.length === 0) return success({ subscription: null }, origin)

  const sub = subscriptions.data[0]
  const firstItem = sub.items.data[0]
  return success({
    subscription_id: sub.id,
    status: sub.status,
    current_period_end: firstItem?.current_period_end ?? null,
    plan: firstItem?.plan ?? null,
    cancel_at_period_end: sub.cancel_at_period_end,
  }, origin)
}

async function handleCancelSubscription(event: APIGatewayProxyEvent, stripe: StripeClient): Promise<APIGatewayProxyResult> {
  const origin = event.headers?.origin || event.headers?.Origin
  const claims = event.requestContext?.authorizer?.claims
  if (!claims) return error(401, 'Unauthorized', origin)

  const body = parseBody(event)
  if (!body) return error(400, 'Request body is required', origin)

  const { subscription_id } = body as { subscription_id?: string }
  if (!subscription_id) return error(400, 'subscription_id is required', origin)

  await stripe.subscriptions.update(subscription_id, { cancel_at_period_end: true })
  return success({ message: 'Subscription will cancel at period end', cancel_at_period_end: true }, origin)
}

async function handleSubscription(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const origin = event.headers?.origin || event.headers?.Origin
  const secretKey = await getStripeSecretKey()
  const stripe = new Stripe(secretKey)

  if (event.httpMethod === 'GET') {
    return handleGetSubscription(event, stripe)
  }

  if (event.httpMethod === 'POST' && event.path?.endsWith('/cancel')) {
    return handleCancelSubscription(event, stripe)
  }

  return error(405, 'Method not allowed', origin)
}

export const handler = withErrorHandler(handleSubscription)
