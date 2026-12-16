import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    throw new Error("Missing Supabase environment variables");
}

export const supabase = createClient(supabaseUrl, supabaseKey);


export async function ensureAuthenticated() {
    const { data: { session } } = await supabase.auth.getSession();

    if (session) return session.user;

    const  { data, error } = await supabase.auth.signInAnonymously();

    if (error) throw error;


    return data.user;
}