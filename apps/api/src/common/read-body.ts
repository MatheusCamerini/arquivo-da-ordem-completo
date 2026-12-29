import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import type { Request } from 'express';

/** Lido só depois das guardas: quem não tem permissão não consegue encher a memória. */
export async function readBody(req: Request, max: number) {
  const chunks: Buffer[] = [];
  let size = 0;
  let tooBig = false;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > max) tooBig = true;
    else chunks.push(chunk);
  }
  if (tooBig) throw new PayloadTooLargeException(`O arquivo passa de ${max / 1024 / 1024} MB`);
  if (!size) throw new BadRequestException('Nenhum arquivo recebido');
  return Buffer.concat(chunks);
}
