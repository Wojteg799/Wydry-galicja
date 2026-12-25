"use client";

import React, { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { format } from "date-fns";
import { pl } from "date-fns/locale";
import {
  LayoutDashboard,
  CalendarDays,
  Database,
  BarChart3,
  MapPin,
  Route,
  Users,
  Settings,
  Plus,
  Sun,
  Moon,
  RefreshCw,
  AlertTriangle,
  X,
  Check,
  ChevronDown,
} from "lucide-react";
import { useAppData } from "@/components/providers/AppDataProvider";
import { EventFormModal } from "@/components/events/EventFormModal";
import { WydryCrest, OrienteeringFlagIcon } from "@/components/brand/BrandMarks";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Pulpit", icon: LayoutDashboard },
  { href: "/kalendarz", label: "Kalendarz", icon: CalendarDays },
  { href: "/zawody", label: "Baza zawodów", icon: Database },
  { href: "/statystyki", label: "Statystyki", icon: BarChart3 },
  { href: "/mapa", label: "Mapa zawodów", icon: MapPin },
  { href: "/trasy", label: "Trasy GPS", icon: Route },
  { href: "/zawodnicy", label: "Zawodnicy", icon: Users },
  { href: "/ustawienia", label: "Ustawienia", icon: Settings },
];

function SidebarNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Nawigacja główna" className="space-y-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive =
          item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] font-medium transition-all",
              isActive ? "font-semibold shadow-sm" : "hover:bg-white/8",
            )}
            style={{
              backgroundColor: isActive ? "var(--bg-sidebar-active)" : undefined,
              color: isActive ? "#ffffff" : "var(--text-on-sidebar-muted)",
            }}
          >
            {isActive && (
              <span
                className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full"
                style={{ backgroundColor: "var(--brand-accent)" }}
              />
            )}
            <Icon className="h-[18px] w-[18px] shrink-0 transition-transform group-hover:scale-105" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

const subscribeTodayNoop = () => () => {};
const getTodayLabelClient = () => format(new Date(), "EEEE, d MMMM yyyy", { locale: pl });
const getTodayLabelServer = () => "";

function HeaderTodayDate() {
  const label = useSyncExternalStore(
    subscribeTodayNoop,
    getTodayLabelClient,
    getTodayLabelServer,
  );

  return (
    <div
      className="flex items-center gap-2 text-sm font-semibold capitalize"
      style={{ color: "var(--text-secondary)" }}
    >
      <OrienteeringFlagIcon size={15} />
      <span>{label || "\u00A0"}</span>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    isLoading,
    isSyncing,
    storageMode,
    syncError,
    clearSyncError,
    error,
    reload,
    users,
    activeUserId,
    setActiveUserId,
    theme,
    toggleTheme,
    openCreateEventModal,
  } = useAppData();

  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setUserMenuOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [userMenuOpen]);

  const activeUser = users.find((u) => u.id === activeUserId) ?? users[0];

  const getAvatarBg = (_userId: string, fallbackColor: string) => {
    return fallbackColor;
  };

  return (
    <div className="flex min-h-screen">
      {/* Boczny panel nawigacji */}
      <aside
        className="sticky top-0 flex h-screen w-68 shrink-0 flex-col justify-between border-r"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-on-sidebar)",
        }}
      >
        <div>
          <div className="h-1 w-full" style={{ backgroundColor: "var(--brand-accent)" }} />

          <div className="space-y-6 px-4 py-5">
            <Link
              href="/"
              className="flex items-center gap-3 rounded-xl px-1 py-1 transition hover:opacity-95"
            >
              <WydryCrest size={48} />
              <div>
                <div className="font-display text-2xl font-extrabold uppercase leading-none tracking-wide text-white">
                  WYDRY GALICJA
                </div>
                <div
                  className="mt-1 text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-on-sidebar-muted)" }}
                >
                  Panel Zawodów
                </div>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => openCreateEventModal()}
              className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-md transition hover:brightness-105 active:scale-[0.99]"
              style={{ backgroundColor: "var(--brand-accent)" }}
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              Dodaj zawody
            </button>

            <Suspense fallback={<div className="h-64" />}>
              <SidebarNav />
            </Suspense>
          </div>
        </div>
      </aside>

      {/* Główny obszar roboczy */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="sticky top-0 z-[1100] flex items-center justify-between gap-4 border-b px-8 py-2.5 backdrop-blur-md"
          style={{
            backgroundColor: "color-mix(in srgb, var(--bg-surface) 88%, transparent)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <Suspense fallback={<div className="h-5 w-44" />}>
            <HeaderTodayDate />
          </Suspense>

          <div className="flex items-center gap-2.5">
            <button
            type="button"
            onClick={() => void reload()}
            disabled={isSyncing}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border transition hover:opacity-80 disabled:opacity-50"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-app)",
            }}
            title={storageMode === "supabase" ? "Odśwież dane z bazy" : "Odśwież dane"}
            aria-label="Odśwież dane"
          >
            <RefreshCw className={cn("h-4 w-4", isSyncing && "animate-spin")} />
          </button>

          {/* Mały guziczek trybu jasnego / ciemnego */}
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border transition hover:opacity-80"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-app)",
            }}
            title={theme === "light" ? "Tryb ciemny" : "Tryb jasny"}
            aria-label={theme === "light" ? "Włącz tryb ciemny" : "Włącz tryb jasny"}
          >
            {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          {/* Rozwijana ikonka profilu (W / M / Z) */}
          <div ref={userMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setUserMenuOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              title={`Aktywny zawodnik: ${activeUser?.firstName ?? "Wybierz"}`}
              className="inline-flex items-center gap-1 rounded-full border p-0.5 pr-2 transition hover:opacity-90"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-app)",
              }}
            >
              <span
                className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-extrabold text-white shadow-2xs"
                style={{
                  backgroundColor: activeUser
                    ? getAvatarBg(activeUser.id, activeUser.color)
                    : "#FF6900",
                }}
              >
                {(activeUser?.firstName?.[0] ?? "W").toUpperCase()}
              </span>
              <ChevronDown className="h-3.5 w-3.5" style={{ color: "var(--text-muted)" }} />
            </button>

            {userMenuOpen && (
              <div
                role="menu"
                className="card-elevated absolute right-0 z-50 mt-2 w-48 rounded-xl p-1.5 shadow-lg"
              >
                <div
                  className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Przełącz profil
                </div>
                {users.map((u) => {
                  const isSelected = u.id === activeUserId;
                  const bg = getAvatarBg(u.id, u.color);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActiveUserId(u.id);
                        setUserMenuOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm font-medium transition hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <span className="flex items-center gap-2.5">
                        <span
                          className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold text-white"
                          style={{ backgroundColor: bg }}
                        >
                          {u.firstName[0].toUpperCase()}
                        </span>
                        <span className={isSelected ? "font-bold" : ""}>{u.firstName}</span>
                      </span>
                      {isSelected && (
                        <Check className="h-4 w-4" style={{ color: "var(--brand-forest)" }} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-8 py-6">
          {syncError && (
            <div
              className="mb-5 flex items-center justify-between gap-4 rounded-xl border px-4 py-3 text-sm font-medium"
              style={{
                backgroundColor: "var(--status-warning-soft)",
                borderColor: "var(--status-warning)",
                color: "var(--status-warning)",
              }}
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{syncError}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void reload()}
                  className="rounded-lg border px-2.5 py-1 text-xs font-semibold"
                  style={{ borderColor: "var(--status-warning)" }}
                >
                  Odśwież teraz
                </button>
                <button
                  type="button"
                  onClick={clearSyncError}
                  aria-label="Zamknij komunikat"
                  className="p-1"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {error ? (
            <div
              className="rounded-2xl border p-6"
              style={{
                backgroundColor: "var(--status-danger-soft)",
                borderColor: "var(--status-danger)",
                color: "var(--status-danger)",
              }}
            >
              <p className="font-semibold">Wystąpił błąd podczas odczytu bazy danych:</p>
              <p className="mt-1 text-sm">{error}</p>
              <button
                type="button"
                onClick={() => void reload()}
                className="mt-4 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white"
                style={{ backgroundColor: "var(--status-danger)" }}
              >
                <RefreshCw className="h-4 w-4" />
                Spróbuj ponownie
              </button>
            </div>
          ) : isLoading ? (
            <div className="space-y-4">
              <div className="h-12 w-96 animate-pulse rounded-xl bg-black/10 dark:bg-white/10" />
              <div className="h-48 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10" />
              <div className="grid grid-cols-3 gap-4">
                <div className="h-28 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10" />
                <div className="h-28 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10" />
                <div className="h-28 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10" />
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      <EventFormModal />
    </div>
  );
}
