import { Router, Request, Response } from 'express';
import { getDbMode } from '../config/database.ts';
import { getStorageDriver } from '../services/storageService.ts';

const router = Router();

router.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'OK',
    service: 'CloudStore E-Commerce & Cloud Inventory API',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database: getDbMode(),
    storageDriver: getStorageDriver(),
  });
});

export default router;
