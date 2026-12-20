import { z } from 'zod';

const email = z.string().trim().email('Enter a valid email').transform((v) => v.toLowerCase());

const password = z.string().min(8, 'Password must be at least 8 characters');

export const registerSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required').max(120),
  email,
  password,
  phone: z.string().trim().optional(),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password,
});

export const verifyEmailSchema = z.object({
  token: z.string().min(1),
});
