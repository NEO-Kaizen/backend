import type { Request, Response } from "express";
import * as service from "./sla.service.ts";

export const getActivePolicy = async (_req: Request, res: Response): Promise<Response> => {
  const response = await service.getActivePolicy();
  return res.status(200).json(response);
};
