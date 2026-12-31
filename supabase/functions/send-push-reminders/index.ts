// Supabase Edge Function: send-push-reminders
// Dispatches background Web Push study reminders, countdown alerts, and test pushes.
// Reads VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY from Deno.env.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import webpush from 'npm:web-push@3.6.7';
import { buildCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';

const EXTRA_CORS_HEADERS = {
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};

interface PushRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return handleCorsPreflight(req);
  }

  const corsHeaders = buildCorsHeaders(req, EXTRA_CORS_HEADERS);

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method Not Allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
  const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
  const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:reminders@locus.study';
  const cronSecret = Deno.env.get('CRON_SECRET') ?? '';

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ ok: false, error: 'Missing Supabase server env' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  // Authorize BEFORE checking push key configuration so unauthenticated callers always get 401
  const providedCronSecret = req.headers.get('x-cron-secret') ?? '';
  const isCronAuthorized = Boolean(cronSecret && providedCronSecret === cronSecret);

  let targetUserId: string | null = null;
  if (!isCronAuthorized) {
    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ ok: false, error: 'Invalid session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    targetUserId = userData.user.id;
  }

  if (!vapidPublicKey || !vapidPrivateKey) {
    return new Response(
      JSON.stringify({ ok: false, skipped: true, reason: 'Push keys not configured' }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  }

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  let body: { testOnly?: boolean } = {};
  try {
    body = (await req.json()) as { testOnly?: boolean };
  } catch {
    body = {};
  }

  const query = admin
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth');

  if (targetUserId) {
    query.eq('user_id', targetUserId);
  }

  const { data: subscriptions, error: subErr } = await query;
  if (subErr) {
    return new Response(JSON.stringify({ ok: false, error: subErr.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const rows = (subscriptions ?? []) as PushRow[];
  let sentCount = 0;
  let prunedCount = 0;

  for (const row of rows) {
    const payload = JSON.stringify(
      body.testOnly
        ? {
            title: 'LOCUS Study Reminder',
            body: 'Background alerts are active on this device. Ready for a deep focus sprint?',
            url: '/focus',
          }
        : {
            title: 'Time for your daily LOCUS session',
            body: 'Keep your streak alive — check Today’s Rituals or start a 25-minute sprint.',
            url: '/',
          },
    );

    try {
      await webpush.sendNotification(
        {
          endpoint: row.endpoint,
          keys: {
            p256dh: row.p256dh,
            auth: row.auth,
          },
        },
        payload,
      );
      sentCount += 1;
    } catch (err) {
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode?: number }).statusCode)
          : 0;

      // Prune expired / unsubscribed endpoints automatically
      if (statusCode === 404 || statusCode === 410) {
        await admin.from('push_subscriptions').delete().eq('id', row.id);
        prunedCount += 1;
      }
    }
  }

  return new Response(
    JSON.stringify({
      ok: true,
      sentCount,
      prunedCount,
      totalChecked: rows.length,
    }),
    {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    },
  );
});
