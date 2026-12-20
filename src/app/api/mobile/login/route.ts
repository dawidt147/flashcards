import { NextResponse } from "next/server";
import bcrypt from "bcrypt";
import { z } from "zod";
import { getUserByEmail } from "@/lib/convex/users";
import { signMobileJwt } from "@/lib/auth/mobile-jwt";

const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(6),
});

export async function POST(request: Request) {
  try {
    const json = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 400 });
    }

    const user = await getUserByEmail(parsed.data.email);
    if (!user) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    if (user.status === "pending") {
      return NextResponse.json({ error: "Activate your account first." }, { status: 403 });
    }

    const matches = await bcrypt.compare(parsed.data.password, user.password);
    if (!matches) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const token = signMobileJwt({ sub: user._id, email: user.email });

    return NextResponse.json({
      token,
      user: {
        id: user._id,
        email: user.email,
        userName: user.userName,
      },
    });
  } catch (error) {
    console.error("Mobile login failed:", error);
    return NextResponse.json({ error: "Unable to sign in right now." }, { status: 500 });
  }
}
