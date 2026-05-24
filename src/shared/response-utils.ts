import type { APIGatewayProxyResult } from 'aws-lambda'

const DEFAULT_CORS_HEADERS = {
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
}

export function corsHeaders(origin?: string): Record<string, string> {
  return {
    ...DEFAULT_CORS_HEADERS,
    'Access-Control-Allow-Origin': origin || '*',
  }
}

export function success(body: unknown, origin?: string): APIGatewayProxyResult {
  return {
    statusCode: 200,
    headers: corsHeaders(origin),
    body: JSON.stringify(body),
  }
}

export function error(statusCode: number, message: string, origin?: string): APIGatewayProxyResult {
  return {
    statusCode,
    headers: corsHeaders(origin),
    body: JSON.stringify({ message }),
  }
}
