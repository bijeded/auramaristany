import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe";

interface VariantResult {
  id: string;
  name: string;
  stripe_price_id: string | null;
}

interface ProfileResult {
  stripe_customer_id: string | null;
  full_name: string;
  email: string;
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const body = await request.json();
  const { variantSlug } = body;

  if (!variantSlug || typeof variantSlug !== "string") {
    return NextResponse.json({ error: "variantSlug requerido" }, { status: 400 });
  }

  const { data: variantRaw } = await supabase
    .from("program_variants")
    .select("id, name, stripe_price_id")
    .eq("slug", variantSlug)
    .eq("is_active", true)
    .single();

  const variant = variantRaw as VariantResult | null;

  if (!variant) {
    return NextResponse.json({ error: "Variante no encontrada" }, { status: 404 });
  }

  // Sin puerta de elegibilidad: Aura evalúa a cada cliente fuera de la plataforma y la manda al
  // checkout de su nivel. Cualquiera con la URL puede suscribirse a cualquier nivel; si eso llega
  // a ser un problema, la solución es una aprobación emitida por Aura.

  const { data: profileRaw } = await supabase
    .from("profiles")
    .select("stripe_customer_id, full_name, email")
    .eq("id", user.id)
    .single();

  const profile = profileRaw as ProfileResult | null;

  let customerId = profile?.stripe_customer_id ?? null;

  if (!customerId) {
    const customer = await stripe.customers.create({
      email: profile?.email ?? user.email ?? undefined,
      name: profile?.full_name ?? undefined,
      metadata: { supabase_user_id: user.id },
    });
    customerId = customer.id;
    await supabase
      .from("profiles")
      .update({ stripe_customer_id: customerId })
      .eq("id", user.id);
  }

  if (!variant.stripe_price_id) {
    return NextResponse.json(
      { error: "Precio de Stripe no configurado para esta variante" },
      { status: 500 }
    );
  }

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    payment_method_types: ["card"],
    mode: "subscription",
    line_items: [{ price: variant.stripe_price_id, quantity: 1 }],
    success_url: `${process.env.NEXT_PUBLIC_APP_URL}/portal/activando`,
    cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/checkout/${variantSlug}`,
    metadata: {
      supabase_user_id: user.id,
      variant_id: variant.id,
      variant_slug: variantSlug,
    },
    subscription_data: {
      metadata: { supabase_user_id: user.id, variant_id: variant.id },
    },
  });

  return NextResponse.json({ url: session.url });
}
