export function buildCorsConfig(allowedOrigins?: string[]): Record<string, string> {
  const origin = allowedOrigins?.length === 1 ? allowedOrigins[0] : '*'
  return {
    AllowMethods: "'GET,POST,PUT,PATCH,DELETE,OPTIONS'",
    AllowHeaders: "'Content-Type,Authorization'",
    AllowOrigin: `'${origin}'`,
  }
}

export function buildGatewayResponses(
  allowOrigin: string,
  allowHeaders: string,
  allowMethods: string,
): Record<string, unknown> {
  const headers = {
    'Access-Control-Allow-Origin': `'${allowOrigin}'`,
    'Access-Control-Allow-Headers': `'${allowHeaders}'`,
    'Access-Control-Allow-Methods': `'${allowMethods}'`,
  }
  return {
    DEFAULT_4XX: { ResponseParameters: { Headers: { ...headers } } },
    DEFAULT_5XX: { ResponseParameters: { Headers: { ...headers } } },
  }
}
