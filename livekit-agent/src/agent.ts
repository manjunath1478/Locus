import 'dotenv/config';
import {
  type JobContext,
  type JobProcess,
  WorkerOptions,
  cli,
  defineAgent,
  llm,
  voice,
} from '@livekit/agents';
import * as openai from '@livekit/agents-plugin-openai';
import * as silero from '@livekit/agents-plugin-silero';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/**
 * LOCUS — Lumi LiveKit Voice Agent (Node.js)
 * Deployable to LiveKit Cloud Free Build plan (1,000 free agent min/mo, no credit card).
 * Uses NVIDIA NIM (or FreeLLMAPI) via OpenAI-compatible baseURL and forwards LOCUS
 * app actions directly to the React frontend via LiveKit RPC (`locus.action`).
 */
export default defineAgent({
  prewarm: async (proc: JobProcess) => {
    proc.userData.vad = await silero.VAD.load();
  },
  entry: async (ctx: JobContext) => {
    await ctx.connect();
    const participant = await ctx.waitForParticipant();

    const baseURL =
      process.env.NVIDIA_BASE_URL?.trim() || 'https://integrate.api.nvidia.com/v1';
    const apiKey = process.env.NVIDIA_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();
    const model =
      process.env.NVIDIA_FAST_MODEL?.trim() || 'nvidia/nemotron-3.5-lightning-30b-a3b';

    const agent = new voice.Agent({
      instructions: [
        'You are Lumi, the fast, friendly study co-pilot inside LOCUS.',
        'Keep voice replies crisp (1–3 short sentences) unless the user asks for a deep explanation.',
        'When the user asks to navigate, start a Pomodoro timer, add a task, or open notes/batches, call the `run_locus_action` tool immediately.',
      ].join(' '),
      tools: {
        run_locus_action: llm.tool({
          description:
            'Trigger a LOCUS frontend navigation, timer, task, or study automation command.',
          parameters: z.object({
            command: z
              .string()
              .describe('Natural-language or structured LOCUS action command'),
          }),
          execute: async ({ command }) => {
            try {
              const res = await ctx.room.localParticipant?.performRpc({
                destinationIdentity: participant.identity,
                method: 'locus.action',
                payload: JSON.stringify({ command }),
                responseTimeout: 5000,
              });
              return res || 'Done.';
            } catch {
              return 'Could not reach the LOCUS app tab to run that action.';
            }
          },
        }),
      },
    });

    const session = new voice.AgentSession({
      vad: ctx.proc.userData.vad as silero.VAD,
      llm: new openai.LLM({
        model,
        apiKey,
        baseURL,
      }),
      stt: new openai.STT({
        model: process.env.STT_MODEL?.trim() || 'whisper-large-v3',
        apiKey: process.env.FREELLMAPI_API_KEY?.trim() || apiKey,
        baseURL: process.env.FREELLMAPI_BASE_URL?.trim() || baseURL,
      }),
      tts: new openai.TTS({
        model: process.env.TTS_MODEL?.trim() || 'tts-1',
        voice: process.env.TTS_VOICE?.trim() || 'alloy',
        apiKey: process.env.FREELLMAPI_API_KEY?.trim() || apiKey,
        baseURL: process.env.FREELLMAPI_BASE_URL?.trim() || baseURL,
      }),
    });

    await session.start({ agent, room: ctx.room });
    await session.generateReply({
      instructions: 'Greet the user warmly in one short sentence and ask what they are studying.',
    });
  },
});

cli.runApp(new WorkerOptions({ agent: fileURLToPath(import.meta.url) }));
