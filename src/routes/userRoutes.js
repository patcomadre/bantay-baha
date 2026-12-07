import { Router } from 'express';
import * as users from '../controllers/userController.js';
import { requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireRole('mdrrmo'));
router.get('/', users.list);
router.get('/:id', users.getOne);
router.post('/', users.create);
router.put('/:id', users.update);
router.delete('/:id', users.remove);
export default router;
