import { api, unwrap } from './api'
import type { AuthPayload, Business, User } from '@/types'

export const authService = {
  login: (mobile_number: string, password: string) =>
    unwrap<AuthPayload>(api.post('/auth/login/', { mobile_number, password })),
  register: (body: { name: string; mobile_number: string; password: string; business_name: string }) =>
    unwrap<AuthPayload>(api.post('/auth/register/', body)),
  logout: () => api.post('/auth/logout/'),
  me: () => unwrap<{ user: User; business: Business }>(api.get('/auth/me/')),
  changePassword: (current_password: string, new_password: string) =>
    unwrap<AuthPayload>(api.post('/auth/change-password/', { current_password, new_password })),
}
