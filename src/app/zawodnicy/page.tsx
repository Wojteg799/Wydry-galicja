"use client";

import React, { useState } from "react";
import { Award, CheckCircle2, Edit3 } from "lucide-react";
import { useAppData } from "@/components/providers/AppDataProvider";
import { formatDistanceKm, formatDurationSeconds } from "@/domain/time";
import type { User } from "@/domain/types";

export default function AthletesPage() {
  const { users, activeUserId, setActiveUserId, snapshot, updateUserProfile } = useAppData();
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editDesc, setEditDesc] = useState("");
  const [editColor, setEditColor] = useState("#1B4332");

  const individualResults = (snapshot?.individualResults ?? []).filter((r) => !r.deletedAt);
  const teamResults = (snapshot?.teamResults ?? []).filter((r) => !r.deletedAt);

  const openEdit = (u: User) => {
    setEditingUser(u);
    setEditDesc(u.description ?? "");
    setEditColor(u.color);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    await updateUserProfile(editingUser.id, {
      description: editDesc.trim(),
      color: editColor,
    });
    setEditingUser(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">Zawodnicy</h1>
      </div>

      <div className="grid grid-cols-3 gap-6">
        {users.map((u) => {
          const isCurrent = u.id === activeUserId;
          const userInd = individualResults.filter((r) => r.userId === u.id && r.status !== "DNS");
          const userTeam = teamResults.filter(
            (tr) => tr.memberUserIds.includes(u.id) && tr.status !== "DNS",
          );
          const totalDist =
            userInd.reduce((acc, r) => acc + (r.actualDistanceMeters ?? 0), 0) +
            userTeam.reduce((acc, r) => acc + (r.actualDistanceMeters ?? 0), 0);
          const totalTime =
            userInd.reduce((acc, r) => acc + (r.officialTimeSeconds ?? 0), 0) +
            userTeam.reduce((acc, r) => acc + (r.officialTimeSeconds ?? 0), 0);

          return (
            <div
              key={u.id}
              className="flex flex-col justify-between rounded-2xl border p-6"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: isCurrent ? u.color : "var(--border-subtle)",
              }}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div
                    className="flex h-14 w-14 items-center justify-center rounded-2xl text-lg font-bold text-white"
                    style={{ backgroundColor: u.color }}
                  >
                    {u.firstName.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex items-center gap-2">
                    {isCurrent && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
                        style={{
                          backgroundColor: "var(--brand-forest-soft)",
                          color: "var(--brand-forest)",
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Aktywny
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(u)}
                      className="rounded-lg border p-1.5 hover:opacity-80"
                      style={{ borderColor: "var(--border-subtle)" }}
                      title="Edytuj profil"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <h2 className="text-xl font-bold">{u.firstName}</h2>
                  <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>
                    {u.description || "Członek drużyny Wydry Galicja"}
                  </p>
                </div>

                <div
                  className="space-y-1.5 rounded-xl px-4 py-3 text-sm"
                  style={{ backgroundColor: "var(--bg-surface-muted)" }}
                >
                  <div className="flex items-center gap-2">
                    <Award className="h-4 w-4" style={{ color: "var(--brand-accent)" }} />
                    <span>
                      Zarejestrowanych startów: <strong>{userInd.length + userTeam.length}</strong>
                    </span>
                  </div>
                  <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    Łączny dystans: <strong>{formatDistanceKm(totalDist, 1)}</strong> • Czas:{" "}
                    <strong className="font-mono">{formatDurationSeconds(totalTime)}</strong>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveUserId(u.id)}
                className="mt-5 w-full rounded-xl border px-4 py-2.5 text-sm font-semibold transition hover:opacity-85"
                style={{
                  borderColor: isCurrent ? u.color : "var(--border-strong)",
                  backgroundColor: isCurrent ? u.color : "transparent",
                  color: isCurrent ? "#ffffff" : "var(--text-primary)",
                }}
              >
                {isCurrent ? "Wybrano ten profil" : `Przełącz na: ${u.firstName}`}
              </button>
            </div>
          );
        })}
      </div>

      {editingUser && (
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="max-w-lg space-y-4 rounded-2xl border p-6"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <h3 className="text-lg font-bold">Edycja profilu: {editingUser.firstName}</h3>
          <div>
            <label className="mb-1 block text-sm font-medium">Opis zawodnika</label>
            <textarea
              rows={2}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-sm"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-strong)",
              }}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Kolor zawodnika (wykresy i mapa)</label>
            <input
              type="color"
              value={editColor}
              onChange={(e) => setEditColor(e.target.value)}
              className="h-10 w-20 cursor-pointer rounded border"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded-lg px-4 py-2 text-sm font-semibold text-white"
              style={{ backgroundColor: "var(--brand-forest)" }}
            >
              Zapisz profil
            </button>
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="rounded-lg border px-4 py-2 text-sm font-medium"
              style={{ borderColor: "var(--border-strong)" }}
            >
              Anuluj
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
