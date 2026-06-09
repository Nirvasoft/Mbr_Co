import { z } from 'zod';

export const LoginDto = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
  captchaToken: z.string().optional(),
  deviceFingerprint: z.string().optional(),
  rememberDevice: z.boolean().optional().default(false),
});
export type LoginDto = z.infer<typeof LoginDto>;

export const MfaVerifyDto = z.object({
  mfaToken: z.string().uuid('Invalid MFA token'),
  code: z.string().min(6).max(8),
  deviceFingerprint: z.string().optional(),
  trustDevice: z.boolean().optional().default(false),
});
export type MfaVerifyDto = z.infer<typeof MfaVerifyDto>;

export const RefreshTokenDto = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});
export type RefreshTokenDto = z.infer<typeof RefreshTokenDto>;

export const LogoutDto = z.object({
  allDevices: z.boolean().optional().default(false),
});
export type LogoutDto = z.infer<typeof LogoutDto>;

export const ForgotPasswordDto = z.object({
  email: z.string().email(),
  captchaToken: z.string().optional(),
});
export type ForgotPasswordDto = z.infer<typeof ForgotPasswordDto>;

export const ResetPasswordDto = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(12).max(128),
});
export type ResetPasswordDto = z.infer<typeof ResetPasswordDto>;

export const ChangePasswordDto = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(12).max(128),
});
export type ChangePasswordDto = z.infer<typeof ChangePasswordDto>;
