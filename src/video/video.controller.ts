import { Controller, Get, Query, Req, Res, HttpStatus } from '@nestjs/common';
import { Request, Response } from 'express';
import { VideoService } from './video.service';

@Controller('video')
export class VideoController {
  constructor(private readonly videoService: VideoService) {}

  @Get('stream')
  async stream(@Req() req: Request, @Res() res: Response, @Query('url') url: string) {
    if (!url) return res.status(HttpStatus.BAD_REQUEST).send('query param "url" is required');

    try {
      const parsed = new URL(url);
      const allowed = (process.env.ALLOWED_HOSTS || '').split(',').map(s => s.trim()).filter(Boolean);
      if (allowed.length && !allowed.includes(parsed.hostname)) {
        return res.status(HttpStatus.FORBIDDEN).send('host not allowed');
      }
    } catch {
      return res.status(HttpStatus.BAD_REQUEST).send('invalid url');
    }

    const clientRange = req.headers.range as string | undefined;

    try {
      const headResp = await this.videoService.head(url);
      const totalSize = headResp?.headers['content-length'] ? parseInt(headResp.headers['content-length'], 10) : undefined;
      const contentTypeFromHead = headResp?.headers['content-type'];

      const remoteResp = await this.videoService.proxyRequest(url, clientRange);

      const copyHeaders = ['cache-control', 'last-modified', 'expires'];
      copyHeaders.forEach(h => {
        const v = remoteResp.headers[h];
        if (v) res.setHeader(h, v as string);
      });

      const acceptRanges = remoteResp.headers['accept-ranges'] || 'bytes';
      res.setHeader('accept-ranges', acceptRanges as string);

      let contentType = remoteResp.headers['content-type'] || contentTypeFromHead || '';
      if ((!contentType || contentType === 'application/octet-stream') && /\.mp4($|\?)/i.test(url)) {
        contentType = 'video/mp4';
      }
      if (contentType) res.setHeader('content-type', contentType);

      try { res.removeHeader && res.removeHeader('content-disposition'); } catch (e) {}

      if (clientRange && remoteResp.status === 200) {
        if (typeof totalSize === 'number') {
          const m = clientRange.match(/bytes=(\d*)-(\d*)/);
          if (m) {
            const start = m[1] === '' ? 0 : parseInt(m[1], 10);
            const end = m[2] === '' ? totalSize - 1 : parseInt(m[2], 10);
            if (!Number.isNaN(start) && !Number.isNaN(end) && start <= end) {
              const partialLen = end - start + 1;
              res.setHeader('content-range', `bytes ${start}-${end}/${totalSize}`);
              res.setHeader('content-length', String(partialLen));
              res.status(206);
            } else {
              if (remoteResp.headers['content-length']) res.setHeader('content-length', remoteResp.headers['content-length'] as string);
              res.status(remoteResp.status);
            }
          } else {
            res.status(remoteResp.status);
          }
        } else {
          if (remoteResp.headers['content-length']) res.setHeader('content-length', remoteResp.headers['content-length'] as string);
          res.status(remoteResp.status);
        }
      } else {
        if (remoteResp.headers['content-length']) res.setHeader('content-length', remoteResp.headers['content-length'] as string);
        if (remoteResp.headers['content-range']) res.setHeader('content-range', remoteResp.headers['content-range'] as string);
        res.status(remoteResp.status);
      }

      const stream = remoteResp.data as NodeJS.ReadableStream;
      stream.pipe(res);

      stream.on('error', (err: any) => {
        console.error('remote stream error', err);
        try {
          if (!res.headersSent) res.status(500).end('remote stream error');
          else res.end();
        } catch (e) {}
      });

      req.on('close', () => {
        try { (stream as any).destroy && (stream as any).destroy(); } catch(e) {}
      });
    } catch (err: any) {
      console.error('proxy error', err?.message || err);
      return res.status(502).send('failed to fetch remote media');
    }
  }
}
