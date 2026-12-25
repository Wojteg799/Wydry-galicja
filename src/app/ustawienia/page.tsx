"use client";

import React, { useRef, useState } from "react";
import { Sun, Moon, Download, Upload, RotateCcw, Trash2, Cloud, HardDrive } from "lucide-react";
import { useAppData } from "@/components/providers/AppDataProvider";

export default function SettingsPage() {
  const {
    theme,
    toggleTheme,
    snapshot,
    storageMode,
    lastSyncedAt,
    exportSnapshotJson,
    importSnapshotJson,
    resetToDemoData,
    clearDemoData,
    clearToEmptyData,
  } = useAppData();

  const demoEventsCount = (snapshot?.events ?? []).filter((e) =>
    e.id.startsWith("evt-demo-"),
  ).length;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleExport = async () => {
    try {
      const json = await exportSnapshotJson();
      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `wydry-galicja-kopia-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setFeedback({ type: "ok", text: "Pobrano pełną kopię zapasową JSON." });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Błąd podczas eksportu.",
      });
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importSnapshotJson(text);
      setFeedback({ type: "ok", text: "Zaimportowano kopię zapasową JSON." });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Niepoprawny plik kopii JSON.",
      });
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Ustawienia i kopie zapasowe</h1>
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          Zarządzanie wyglądem, synchronizacją danych oraz eksportem i importem kopii zapasowych.
        </p>
      </div>

      {feedback && (
        <div
          className="rounded-xl px-4 py-3 text-sm font-semibold"
          style={{
            backgroundColor:
              feedback.type === "ok" ? "var(--status-success-soft)" : "var(--status-danger-soft)",
            color: feedback.type === "ok" ? "var(--status-success)" : "var(--status-danger)",
          }}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-2 gap-6">
        <section
          className="rounded-2xl border p-6"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <h2 className="text-lg font-bold">Wygląd aplikacji</h2>
          <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>
            Przełącz pomiędzy trybem jasnym i ciemnym dla wygody pracy.
          </p>
          <div
            className="mt-4 flex items-center justify-between rounded-xl border p-4"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div>
              <div className="font-semibold">Motyw interfejsu</div>
              <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                Aktualny: {theme === "light" ? "Jasny" : "Ciemny"}
              </div>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white"
              style={{ backgroundColor: "var(--brand-forest)" }}
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              Przełącz motyw
            </button>
          </div>
        </section>

        <section
          className="rounded-2xl border p-6"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <h2 className="text-lg font-bold">Współdzielenie danych i kopia zapasowa</h2>
          <div
            className="mt-2 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium"
            style={{
              backgroundColor:
                storageMode === "supabase"
                  ? "var(--status-success-soft)"
                  : "var(--bg-surface-muted)",
              color:
                storageMode === "supabase" ? "var(--status-success)" : "var(--text-primary)",
            }}
          >
            {storageMode === "supabase" ? (
              <>
                <Cloud className="h-4 w-4 shrink-0" />
                <span>
                  Aktywna wspólna baza Supabase (ostatnia synchronizacja:{" "}
                  {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString("pl-PL") : "—"})
                </span>
              </>
            ) : (
              <>
                <HardDrive className="h-4 w-4 shrink-0" />
                <span>
                  Tryb lokalny (IndexedDB) — aby Wiesiek, Marek i Zbyszek widzieli wspólne dane z
                  różnych komputerów, dodaj zmienne SUPABASE_URL i SUPABASE_SERVICE_ROLE_KEY w .env.
                </span>
              </>
            )}
          </div>
          <p className="mt-2 text-sm" style={{ color: "var(--text-secondary)" }}>
            Zapisanych wydarzeń: <strong>{snapshot?.events.length ?? 0}</strong> • Wyników
            indywidualnych: <strong>{snapshot?.individualResults.length ?? 0}</strong> • Wyników
            drużynowych: <strong>{snapshot?.teamResults.length ?? 0}</strong>
          </p>

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white"
              style={{ backgroundColor: "var(--brand-forest)" }}
            >
              <Download className="h-4 w-4" />
              Eksportuj kopię JSON
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <Upload className="h-4 w-4" />
              Importuj kopię JSON
            </button>
          </div>

          <div
            className="mt-5 flex flex-wrap gap-3 border-t pt-4"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={() => {
                void resetToDemoData()
                  .then(() =>
                    setFeedback({
                      type: "ok",
                      text:
                        storageMode === "supabase"
                          ? "Wgrano zestaw 64 wydarzeń demonstracyjnych do wspólnej bazy."
                          : "Przywrócono 64 wydarzenia demonstracyjne.",
                    }),
                  )
                  .catch((err) =>
                    setFeedback({
                      type: "err",
                      text: err instanceof Error ? err.message : "Nie udało się załadować zestawu demo.",
                    }),
                  );
              }}
              className="inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Załaduj zestaw demo (64 zawody)
            </button>

            <button
              type="button"
              disabled={demoEventsCount === 0}
              onClick={() => {
                void clearDemoData()
                  .then(() =>
                    setFeedback({
                      type: "ok",
                      text: "Usunięto wszystkie dane demo — Twoje własne zawody i wyniki pozostały bezpieczne.",
                    }),
                  )
                  .catch((err) =>
                    setFeedback({
                      type: "err",
                      text: err instanceof Error ? err.message : "Nie udało się usunąć danych demo.",
                    }),
                  );
              }}
              className="inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
              style={{ borderColor: "var(--status-danger)", color: "var(--status-danger)" }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Usuń dane demo ({demoEventsCount})
            </button>

            {storageMode === "local" && (
              <button
                type="button"
                onClick={() => {
                  void clearToEmptyData()
                    .then(() =>
                      setFeedback({
                        type: "ok",
                        text: "Wyczyszczono bazę lokalną — możesz zacząć wpisywać własne zawody od zera.",
                      }),
                    )
                    .catch((err) =>
                      setFeedback({
                        type: "err",
                        text: err instanceof Error ? err.message : "Nie udało się wyczyścić bazy lokalnej.",
                      }),
                    );
                }}
                className="inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold"
                style={{ borderColor: "var(--status-danger)", color: "var(--status-danger)" }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Wyczyść bazę lokalną do zera
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
