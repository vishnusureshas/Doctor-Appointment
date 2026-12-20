import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { userController } from '../controllers/user.controller';
import { updateUserSchema } from '../validators/user.schema';

export const userRoutes = Router();

userRoutes.use(authenticate);
userRoutes.get('/me', userController.me);
userRoutes.patch('/me', validate(updateUserSchema), userController.updateMe);
