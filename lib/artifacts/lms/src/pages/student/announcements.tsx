import { useListNews, useListEvents } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Newspaper, CalendarDays, Image as ImageIcon } from "lucide-react";
import { format, parseISO } from "date-fns";

const eventTypeColors: Record<string, string> = {
  exam:     "bg-destructive/10 text-destructive",
  holiday:  "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  meeting:  "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  default:  "bg-primary/10 text-primary",
};

export default function StudentAnnouncementsPage() {
  const { data: newsList = [], isLoading: newsLoading } = useListNews();
  const { data: events = [], isLoading: eventsLoading } = useListEvents();

  const isLoading = newsLoading || eventsLoading;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-serif font-bold tracking-tight">E'lonlar</h1>
        <p className="text-muted-foreground mt-1">Yangiliklar va yaqinlashayotgan tadbirlar.</p>
      </div>

      {/* Yangiliklar */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Newspaper className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-serif font-semibold">Yangiliklar</h2>
        </div>

        {isLoading ? (
          <p className="text-muted-foreground text-sm py-4">Yuklanmoqda...</p>
        ) : newsList.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-muted-foreground text-sm">
              Yangiliklar yo'q.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {newsList.map((n) => (
              <Card key={n.id} className="overflow-hidden flex flex-col">
                {n.imageUrl ? (
                  <div className="h-40 bg-muted overflow-hidden">
                    <img src={n.imageUrl} alt={n.title} className="w-full h-full object-cover" />
                  </div>
                ) : (
                  <div className="h-24 bg-gradient-to-br from-primary/10 to-primary/5 flex items-center justify-center">
                    <ImageIcon className="h-8 w-8 text-primary/30" />
                  </div>
                )}
                <CardContent className="p-4 flex-1 flex flex-col gap-2">
                  <h3 className="font-semibold line-clamp-2 leading-snug">{n.title}</h3>
                  <p className="text-sm text-muted-foreground line-clamp-3 flex-1">{n.content}</p>
                  <p className="text-xs text-muted-foreground pt-1">
                    {format(new Date(n.createdAt), "dd.MM.yyyy")}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Tadbirlar */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-serif font-semibold">Yaqinlashayotgan tadbirlar</h2>
        </div>

        {isLoading ? (
          <p className="text-muted-foreground text-sm py-4">Yuklanmoqda...</p>
        ) : events.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-muted-foreground text-sm">
              Tadbirlar yo'q.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {events.map((ev) => {
              const colorClass = eventTypeColors[ev.type ?? ""] ?? eventTypeColors.default;
              return (
                <div key={ev.id} className="flex items-center gap-4 p-4 rounded-xl border bg-card">
                  <div className="shrink-0 flex flex-col items-center justify-center h-14 w-14 rounded-xl bg-primary/10">
                    <span className="text-lg font-bold text-primary leading-none">
                      {format(parseISO(ev.eventDate), "dd")}
                    </span>
                    <span className="text-xs text-primary/70 uppercase">
                      {format(parseISO(ev.eventDate), "MMM")}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold truncate">{ev.title}</p>
                    {ev.description && (
                      <p className="text-sm text-muted-foreground line-clamp-1 mt-0.5">{ev.description}</p>
                    )}
                  </div>
                  {ev.type && (
                    <span className={`shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full ${colorClass}`}>
                      {ev.type}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
