import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

declare const Deno: {
  env: { get(name: string): string | undefined };
};

export interface AuthSuccess {
  userId: string;
  response?: undefined;
}

export interface AuthFailure {
  userId?: undefined;
  response: Response;
}

export async function requireAuthenticatedUser(
  request: Request,
  corsHeaders: Record<string, string>,
): Promise<AuthSuccess | AuthFailure> {
  const authorization = request.headers.get('Authorization');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');

  if (!authorization || !supabaseUrl || !anonKey) {
    return {
      response: Response.json(
        { error: 'Unauthorized.' },
        { status: 401, headers: corsHeaders },
      ),
    };
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error,
  } = await authClient.auth.getUser();

  if (error || !user) {
    return {
      response: Response.json(
        { error: 'Unauthorized.' },
        { status: 401, headers: corsHeaders },
      ),
    };
  }

  return { userId: user.id };
}
