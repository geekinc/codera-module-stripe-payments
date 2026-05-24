interface ModuleTemplateOptions {
  config: Record<string, unknown>
  project_id: string
  org_id: string
  cognito_user_pool_id: string
  cognito_client_id: string
}

export function buildStandardEnvVars(options: ModuleTemplateOptions): Record<string, string> {
  return {
    MODULE_TYPE: options.config.module_type as string ?? '',
    PROJECT_ID: options.project_id,
    ORG_ID: options.org_id,
    COGNITO_USER_POOL_ID: options.cognito_user_pool_id,
    COGNITO_CLIENT_ID: options.cognito_client_id,
  }
}

export function mergeEnvVars(
  standard: Record<string, string>,
  extra: Record<string, string>,
): Record<string, string> {
  return { ...standard, ...extra }
}
