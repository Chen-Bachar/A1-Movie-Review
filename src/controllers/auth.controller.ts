import type { Request, Response } from 'express';
import * as authService from '../services/auth.service';
import type { LoginInput, RegisterInput, UpdateAccountInput } from '../validators/auth.validator';

export async function register(_req: Request, res: Response): Promise<void> {
  const { body } = res.locals.validated as { body: RegisterInput };
  res.status(201).json({ data: await authService.register(body) });
}

export async function login(_req: Request, res: Response): Promise<void> {
  const { body } = res.locals.validated as { body: LoginInput };
  res.json({ data: await authService.login(body) });
}

export async function getMe(req: Request, res: Response): Promise<void> {
  // `authenticate` runs first on this route, so the user is always set.
  res.json({ data: await authService.getCurrentUser(req.user!.id) });
}

export async function updateMe(req: Request, res: Response): Promise<void> {
  const { body } = res.locals.validated as { body: UpdateAccountInput };
  res.json({ data: await authService.updateCurrentUser(req.user!.id, body) });
}
