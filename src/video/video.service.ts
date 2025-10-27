import { Injectable } from '@nestjs/common';
import axios, { AxiosRequestConfig, AxiosResponse } from 'axios';

@Injectable()
export class VideoService {
  async proxyRequest(url: string, incomingRange?: string, extraHeaders?: Record<string,string>): Promise<AxiosResponse> {
    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (compatible; NestJS-Video-Proxy)',
      ...extraHeaders,
    };
    if (incomingRange) headers['range'] = incomingRange;

    const config: AxiosRequestConfig = {
      method: 'get',
      url,
      responseType: 'stream',
      headers,
      maxRedirects: 5,
      validateStatus: status => (status >= 200 && status < 400) || status === 206,
    };

    const resp = await axios.request(config);
    return resp;
  }

  async head(url: string, extraHeaders?: Record<string,string>) {
    try {
      return await axios.request({
        method: 'HEAD',
        url,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; NestJS-Video-Proxy)',
          ...extraHeaders,
        },
        maxRedirects: 5,
        validateStatus: s => s >= 200 && s < 400,
      });
    } catch (err) {
      return null;
    }
  }
}
