import { supabase } from "./supabase";

export async function testConnection() {
  const { error } = await supabase.from("rooms").select("id").limit(1);

  if (error) {
    console.error("Connection test failed:", error.message);
    return;
  }

  console.log("Supabase connection successful!");
}
