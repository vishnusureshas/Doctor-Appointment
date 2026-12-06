import { z } from 'zod';

const email = z.string().trim().min(1, 'Email is required').email('Enter a valid email');

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters');

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(120, 'Full name must be at most 120 characters'),
  email,
  password,
  phone: z
    .string()
    .trim()
    .refine((value) => value === '' || (value.length >= 6 && value.length <= 20), {
      message: 'Phone must be 6-20 characters',
    })
    .optional(),
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({
    password,
    confirmPassword: z.string().min(1, 'Confirm your password'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const verifyEmailSchema = z.object({
  token: z.string().min(1, 'Verification token is required'),
});
