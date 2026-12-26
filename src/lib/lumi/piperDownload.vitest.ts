import { afterEach, expect, it, vi } from 'vitest';
import { downloadPiperPack, isPiperPackCached, getPiperPackMeta } from './piperVoiceEngine';

afterEach(() => {vi.unstubAllGlobals()});

it('restores completed ranges and verifies the reassembled model before exposing Ready', async () => {
  const files = new Map<string,Response>();
  const cache = {
    match: async (url:string) => files.get(url)?.clone(),
    put: async (url:string, response:Response) => files.set(url,response),
    keys: async () => [...files.keys()].map(url => new Request(url)),
    delete: async (req:Request|string) => files.delete(typeof req === 'string' ? req : req.url),
  };
  vi.stubGlobal('caches',{open:async () => cache});
  vi.stubGlobal('window',{setTimeout});
  const pack = getPiperPackMeta('en');
  const size = 6 * 1024 * 1024;
  let interrupted=true, reads=0;
  vi.stubGlobal('fetch', async (url:string, init:RequestInit) => {
    if(url===pack.configUrl)return Response.json({});
    const [start,end]=new Headers(init.headers).get('Range')!.slice(6).split('-').map(Number);
    if(start===1048576)reads++;
    if(start===5242880&&interrupted)throw Error('Connection dropped');
    return new Response(new Uint8Array(end-start+1).fill(start/1048576),{
      status:206,headers:{'Content-Range':'bytes '+start+'-'+end+'/'+size}
    });
  });
  let model:Uint8Array|undefined;
  vi.stubGlobal('Worker', class {
    onmessage?: (event:unknown)=>void;
    postMessage(data:{model:ArrayBuffer}){
      model=new Uint8Array(data.model);
      this.onmessage?.({data:{samples:new Float32Array([.4]),rate:22050}});
    }
    terminate(){}
  });
  await expect(downloadPiperPack('en')).rejects.toThrow('Retry to resume');
  await vi.waitFor(()=>expect([...files.keys()].some(url=>url.includes('?part='))).toBe(true));
  expect(await isPiperPackCached('en')).toBe(false);
  interrupted=false;
  await downloadPiperPack('en');
  expect(reads).toBe(1);
  expect(model?.length).toBe(size);
  expect(model?.at(1048576)).toBe(1);
  expect(model?.at(-1)).toBe(5);
  expect(await isPiperPackCached('en')).toBe(true);
  expect([...files.keys()].some(url=>url.includes('?part='))).toBe(false);
});
