import { Router } from 'express';
import * as weather from '../controllers/weatherController.js';

const router = Router();
router.get('/:barangayId', weather.forBarangay);
export default router;
