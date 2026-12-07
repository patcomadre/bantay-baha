import { Router } from 'express';
import * as advisories from '../controllers/advisoryController.js';
import { requireRole } from '../middleware/auth.js';

const router = Router();
router.get('/', advisories.list);
router.get('/stats', advisories.stats);
router.get('/export.csv', requireRole('official', 'mdrrmo'), advisories.exportCsv);
router.post('/evaluate', requireRole('mdrrmo'), advisories.evaluate);
router.get('/:id', advisories.getOne);
router.post('/', requireRole('official', 'mdrrmo'), advisories.create);
router.put('/:id', requireRole('official', 'mdrrmo'), advisories.update);
router.delete('/:id', requireRole('mdrrmo'), advisories.remove);
export default router;
