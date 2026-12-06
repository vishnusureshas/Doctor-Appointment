import { Router } from 'express';
import { specializationController } from '../controllers/specialization.controller';

export const specializationRoutes = Router();

specializationRoutes.get('/', specializationController.list);
specializationRoutes.get('/:id', specializationController.getOne);
