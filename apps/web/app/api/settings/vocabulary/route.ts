import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { FIELD_TYPES, validateField, type FieldType } from "@/lib/vocabulary";
import {
  addSkill,
  addVocab,
  deleteSkillByName,
  deleteVocab,
  getLists,
} from "@/lib/vocabulary-store";

function parseField(t: unknown): FieldType | null {
  return typeof t === "string" && (FIELD_TYPES as readonly string[]).includes(t)
    ? (t as FieldType)
    : null;
}

// Add a value to one of the user's controlled lists. Cross-type values are
// rejected (you can't add a skill as a category).
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const field = parseField(body?.type);
  const value = typeof body?.value === "string" ? body.value.trim() : "";
  if (!field) return NextResponse.json({ error: "invalid type" }, { status: 400 });
  if (!value) return NextResponse.json({ error: "value required" }, { status: 400 });

  const lists = await getLists(db, userId);
  const check = validateField(field, value, lists);
  if (!check.ok) {
    return NextResponse.json(
      { error: `"${value}" is already a ${check.conflictType}, not a ${field}` },
      { status: 422 },
    );
  }

  if (field === "skill") await addSkill(db, userId, value);
  else await addVocab(db, userId, field, value);
  return NextResponse.json({ ok: true, type: field, value }, { status: 201 });
}

// Remove a value from a list. Skills in use (linked to a project) are protected.
export async function DELETE(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const field = parseField(body?.type);
  const value = typeof body?.value === "string" ? body.value.trim() : "";
  if (!field) return NextResponse.json({ error: "invalid type" }, { status: 400 });
  if (!value) return NextResponse.json({ error: "value required" }, { status: 400 });

  if (field === "skill") {
    const r = await deleteSkillByName(db, userId, value);
    if (r.inUse) {
      return NextResponse.json(
        { error: "skill is linked to a project; remove it there first" },
        { status: 409 },
      );
    }
    return NextResponse.json({ ok: true });
  }
  await deleteVocab(db, userId, field, value);
  return NextResponse.json({ ok: true });
}
