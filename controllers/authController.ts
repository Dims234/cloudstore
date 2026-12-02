import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import { RowDataPacket } from 'mysql2/promise';
import {
  getDbMode,
  mysqlQuery,
  mysqlExecute,
  readLocalState,
  runLocalTransaction,
  UserRecord,
} from '../config/database.ts';
import { AuthenticatedRequest, signAuthToken } from '../middlewares/authMiddleware.ts';

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

interface UserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: 'admin' | 'customer';
  created_at: string;
}

export async function getAdminStatus(_req: Request, res: Response): Promise<void> {
  try {
    const envConfigured = Boolean(process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim());
    let hasAdmin = false;

    if (getDbMode() === 'mysql') {
      const rows = await mysqlQuery<RowDataPacket[]>(
        "SELECT id FROM users WHERE role = 'admin' LIMIT 1"
      );
      hasAdmin = rows.length > 0;
    } else {
      const state = readLocalState();
      hasAdmin = state.users.some((u) => u.role === 'admin');
    }

    res.json({
      claimed: hasAdmin || envConfigured,
      envConfigured,
    });
  } catch (err) {
    console.error('[AuthController] getAdminStatus error:', err);
    res.status(500).json({ error: 'Gagal memeriksa status admin.' });
  }
}

export async function claimAdmin(req: Request, res: Response): Promise<void> {
  try {
    if (process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim()) {
      res.status(403).json({
        error: 'Akun admin telah dikonfigurasi melalui environment server.',
      });
      return;
    }

    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (name.length < 2) {
      res.status(400).json({ error: 'Nama minimal 2 karakter.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password admin minimal 6 karakter.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);

    if (getDbMode() === 'mysql') {
      const existingAdmins = await mysqlQuery<RowDataPacket[]>(
        "SELECT id FROM users WHERE role = 'admin' LIMIT 1"
      );
      if (existingAdmins.length > 0) {
        res.status(409).json({ error: 'Admin sudah terdaftar. Silakan login.' });
        return;
      }

      const existingEmail = await mysqlQuery<RowDataPacket[]>(
        'SELECT id FROM users WHERE email = ? LIMIT 1',
        [email]
      );
      if (existingEmail.length > 0) {
        res.status(409).json({ error: 'Email sudah digunakan oleh akun lain.' });
        return;
      }

      const result = await mysqlExecute(
        "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')",
        [name, email, passwordHash]
      );

      const user = {
        id: result.insertId,
        name,
        email,
        role: 'admin' as const,
      };
      const token = signAuthToken(user);
      res.status(201).json({ user, token });
      return;
    }

    const createdUser = await runLocalTransaction((state) => {
      if (state.users.some((u) => u.role === 'admin')) {
        throw new Error('ADMIN_ALREADY_CLAIMED');
      }
      if (state.users.some((u) => u.email === email)) {
        throw new Error('EMAIL_EXISTS');
      }
      state.counters.users += 1;
      const newUser: UserRecord = {
        id: state.counters.users,
        name,
        email,
        password_hash: passwordHash,
        role: 'admin',
        created_at: new Date().toISOString(),
      };
      state.users.push(newUser);
      return newUser;
    });

    const user = {
      id: createdUser.id,
      name: createdUser.name,
      email: createdUser.email,
      role: 'admin' as const,
    };
    const token = signAuthToken(user);
    res.status(201).json({ user, token });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'ADMIN_ALREADY_CLAIMED') {
        res.status(409).json({ error: 'Admin sudah terdaftar. Silakan login.' });
        return;
      }
      if (err.message === 'EMAIL_EXISTS') {
        res.status(409).json({ error: 'Email sudah digunakan oleh akun lain.' });
        return;
      }
    }
    console.error('[AuthController] claimAdmin error:', err);
    res.status(500).json({ error: 'Gagal membuat akun admin.' });
  }
}

export async function register(req: Request, res: Response): Promise<void> {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (name.length < 2) {
      res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);

    if (getDbMode() === 'mysql') {
      const existing = await mysqlQuery<RowDataPacket[]>(
        'SELECT id FROM users WHERE email = ? LIMIT 1',
        [email]
      );
      if (existing.length > 0) {
        res.status(409).json({ error: 'Email sudah terdaftar. Silakan login.' });
        return;
      }

      const result = await mysqlExecute(
        "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'customer')",
        [name, email, passwordHash]
      );

      const user = {
        id: result.insertId,
        name,
        email,
        role: 'customer' as const,
      };
      const token = signAuthToken(user);
      res.status(201).json({ user, token });
      return;
    }

    const createdUser = await runLocalTransaction((state) => {
      if (state.users.some((u) => u.email === email)) {
        throw new Error('EMAIL_EXISTS');
      }
      state.counters.users += 1;
      const newUser: UserRecord = {
        id: state.counters.users,
        name,
        email,
        password_hash: passwordHash,
        role: 'customer',
        created_at: new Date().toISOString(),
      };
      state.users.push(newUser);
      return newUser;
    });

    const user = {
      id: createdUser.id,
      name: createdUser.name,
      email: createdUser.email,
      role: 'customer' as const,
    };
    const token = signAuthToken(user);
    res.status(201).json({ user, token });
  } catch (err) {
    if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'Email sudah terdaftar. Silakan login.' });
      return;
    }
    console.error('[AuthController] register error:', err);
    res.status(500).json({ error: 'Terjadi kesalahan saat mendaftarkan akun.' });
  }
}

export async function login(req: Request, res: Response): Promise<void> {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Email dan password wajib diisi dengan benar.' });
      return;
    }

    // Check optional env-configured admin bootstrap passcode override
    const envAdminPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim();
    if (envAdminPassword && email === 'admin@cloudstore.id' && password === envAdminPassword) {
      const user = {
        id: 0,
        name: 'Administrator CloudStore',
        email: 'admin@cloudstore.id',
        role: 'admin' as const,
      };
      const token = signAuthToken(user);
      res.json({ user, token });
      return;
    }

    let foundUser: UserRecord | undefined;

    if (getDbMode() === 'mysql') {
      const rows = await mysqlQuery<UserRow[]>(
        'SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = ? LIMIT 1',
        [email]
      );
      if (rows.length > 0) {
        foundUser = rows[0];
      }
    } else {
      const state = readLocalState();
      foundUser = state.users.find((u) => u.email === email);
    }

    if (!foundUser) {
      res.status(401).json({ error: 'Email atau password salah.' });
      return;
    }

    const isPasswordMatch = await bcrypt.compare(password, foundUser.password_hash);
    if (!isPasswordMatch) {
      res.status(401).json({ error: 'Email atau password salah.' });
      return;
    }

    const user = {
      id: foundUser.id,
      name: foundUser.name,
      email: foundUser.email,
      role: foundUser.role,
    };
    const token = signAuthToken(user);
    res.json({ user, token });
  } catch (err) {
    console.error('[AuthController] login error:', err);
    res.status(500).json({ error: 'Terjadi kesalahan saat proses login.' });
  }
}

export function getMe(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'Tidak terautentikasi.' });
    return;
  }
  res.json({
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
    },
  });
}
