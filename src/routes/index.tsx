import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  DocTripView,
  HomeScreen,
  JoinScreen,
  LocalTripView,
  ParticipantTripView,
} from "@/components/cassa/screens";
import { type Access, loadAccesses, sb } from "@/lib/remote";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Cassa comune — spese di gruppo in viaggio" },
      {
        name: "description",
        content:
          "La cassa comune del viaggio condivisa con tutto il gruppo: versamenti, spese divise, anticipi e rimborsi in tempo reale.",
      },
      { property: "og:title", content: "Cassa comune — spese di gruppo in viaggio" },
      {
        property: "og:description",
        content:
          "Versamenti, spese divise, anticipi e rimborsi: la busta del viaggio sempre in pari.",
      },
    ],
  }),
  component: Index,
});

type View =
  | { kind: "loading" }
  | { kind: "home" }
  | { kind: "local" }
  | { kind: "doc"; tripId: string }
  | { kind: "part"; access: Access }
  | { kind: "join"; invite: string };

function setUrl(invite?: string) {
  const url = invite ? "/?invito=" + invite : "/";
  if (window.location.pathname + window.location.search !== url)
    window.history.replaceState(null, "", url);
}

function Index() {
  const [view, setView] = useState<View>({ kind: "loading" });
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    void sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));

    const invite = new URLSearchParams(window.location.search).get("invito")?.trim() ?? "";
    if (/^[a-f0-9]{48}$/.test(invite)) {
      const access = loadAccesses().find((a) => a.invite === invite);
      setView(access ? { kind: "part", access } : { kind: "join", invite });
    } else {
      setView({ kind: "home" });
    }
    return () => data.subscription.unsubscribe();
  }, []);

  const home = useCallback(() => {
    setUrl();
    setView({ kind: "home" });
    window.scrollTo(0, 0);
  }, []);

  const openAccess = useCallback((access: Access) => {
    setUrl(access.invite);
    setView({ kind: "part", access });
    window.scrollTo(0, 0);
  }, []);

  switch (view.kind) {
    case "loading":
      return <main className="min-h-screen" />;
    case "home":
      return (
        <HomeScreen
          session={session}
          openDoc={(tripId) => {
            setView({ kind: "doc", tripId });
            window.scrollTo(0, 0);
          }}
          openAccess={openAccess}
          openLocal={() => setView({ kind: "local" })}
        />
      );
    case "local":
      return <LocalTripView onBack={home} />;
    case "doc":
      return <DocTripView key={view.tripId} tripId={view.tripId} onBack={home} />;
    case "part":
      return (
        <ParticipantTripView
          key={view.access.invite}
          access={view.access}
          onBack={home}
          onLost={() => setView({ kind: "join", invite: view.access.invite })}
        />
      );
    case "join":
      return <JoinScreen invite={view.invite} onJoined={openAccess} onBack={home} />;
  }
}
