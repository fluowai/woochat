"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import type { Contact, Deal, ContactNote, Tag, Conversation } from "@/types";
import {
  Phone,
  Mail,
  Copy,
  Check,
  User,
  Users,
  Tag as TagIcon,
  DollarSign,
  StickyNote,
  Plus,
  Clock,
  Timer,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  X,
  ChevronDown,
  PanelRightClose,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { format } from "date-fns";
import { useTranslations } from "next-intl";
import { contactHandle } from "@/lib/whatsapp/wa-identity";
import { computeSlaStatus } from "@/lib/routing/round-robin";

interface ContactSidebarProps {
  contact: Contact | null;
  conversation?: Conversation | null;
  onClose?: () => void;
}

export function ContactSidebar({ contact, conversation, onClose }: ContactSidebarProps) {
  const tSidebar = useTranslations("Inbox.sidebar");
  const tThread = useTranslations("Inbox.messageThread");

  const { accountId } = useAuth();
  const [copied, setCopied] = useState(false);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [notes, setNotes] = useState<ContactNote[]>([]);
  const [tags, setTags] = useState<(Tag & { contact_tag_id: string })[]>([]);
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [newNote, setNewNote] = useState("");
  const [addingNote, setAddingNote] = useState(false);

  // Accordion (Sanfona) states for sections
  const [openSections, setOpenSections] = useState({
    sla: true,
    tags: true,
    deals: false,
    notes: true,
  });

  const toggleSection = (section: keyof typeof openSections) => {
    setOpenSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const fetchContactData = useCallback(async () => {
    if (!contact) return;

    const supabase = createClient();

    // Fetch deals, notes, tags, and account tag catalog in parallel
    const [dealsRes, notesRes, tagsRes, allTagsRes] = await Promise.all([
      supabase
        .from("deals")
        .select("*, stage:pipeline_stages(*)")
        .eq("contact_id", contact.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("contact_notes")
        .select("*")
        .eq("contact_id", contact.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("contact_tags")
        .select("id, tag_id, tags(*)")
        .eq("contact_id", contact.id),
      supabase
        .from("tags")
        .select("*")
        .order("name"),
    ]);

    if (dealsRes.data) setDeals(dealsRes.data);
    if (notesRes.data) setNotes(notesRes.data);
    if (allTagsRes.data) setAllTags(allTagsRes.data);
    if (tagsRes.data) {
      const mapped = tagsRes.data
        .filter((ct: Record<string, unknown>) => ct.tags)
        .map((ct: Record<string, unknown>) => ({
          ...(ct.tags as Tag),
          contact_tag_id: ct.id as string,
        }));
      setTags(mapped);
    }
  }, [contact]);

  useEffect(() => {
    fetchContactData();
  }, [fetchContactData]);

  const handleCopyPhone = useCallback(async () => {
    const handle = contact ? contactHandle(contact) : "";
    if (!handle) return;
    await navigator.clipboard.writeText(handle);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [contact]);

  const handleAddTag = useCallback(
    async (tagId: string) => {
      if (!contact) return;
      const supabase = createClient();
      const { data, error } = await supabase
        .from("contact_tags")
        .insert({ contact_id: contact.id, tag_id: tagId })
        .select("id, tag_id, tags(*)")
        .single();

      if (!error && data && data.tags) {
        setTags((prev) => [
          ...prev,
          { ...(data.tags as Tag), contact_tag_id: data.id },
        ]);
      }
    },
    [contact]
  );

  const handleRemoveTag = useCallback(async (contactTagId: string) => {
    const supabase = createClient();
    await supabase.from("contact_tags").delete().eq("id", contactTagId);
    setTags((prev) => prev.filter((t) => t.contact_tag_id !== contactTagId));
  }, []);

  const handleAddNote = useCallback(async () => {
    if (!contact || !newNote.trim()) return;
    if (!accountId) return;
    setAddingNote(true);

    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const user = session?.user;

    const { data, error } = await supabase
      .from("contact_notes")
      .insert({
        contact_id: contact.id,
        account_id: accountId,
        user_id: user?.id,
        note_text: newNote.trim(),
      })
      .select()
      .single();

    if (!error && data) {
      setNotes((prev) => [data, ...prev]);
      setNewNote("");
    }
    setAddingNote(false);
  }, [contact, newNote, accountId]);

  if (!contact) {
    return (
      <div className="flex h-full w-64 lg:w-70 items-center justify-center border-l border-border bg-card">
        <p className="text-sm text-muted-foreground">{tThread("selectConversation")}</p>
      </div>
    );
  }

  const isGroup = Boolean(contact.phone?.includes("@g.us") || contact.company === "Grupo WhatsApp");
  const displayName = contact.name || (isGroup ? "Grupo WhatsApp" : contactHandle(contact));
  const initials = displayName.charAt(0).toUpperCase();
  const unassignedTags = allTags.filter((at) => !tags.some((t) => t.id === at.id));

  return (
    <div className="flex h-full w-full lg:w-64 xl:w-70 flex-col border-l border-border bg-card">
      {/* Header with collapse button for maximum space in chat */}
      <div className="flex items-center justify-between border-b border-border px-3 py-2 bg-muted/20 shrink-0">
        <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
          <User className="h-3.5 w-3.5 text-primary" />
          <span>Detalhes</span>
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Recolher painel"
            title="Recolher painel (aumentar espaço da conversa)"
            className="flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <PanelRightClose className="h-3.5 w-3.5" />
            <span>Recolher</span>
          </button>
        )}
      </div>

      <ScrollArea className="flex-1">
        <div className="p-3 space-y-3">
          {/* Contact Info (Compact) */}
          <div className="flex flex-col items-center text-center pb-1">
            <div
              className={cn(
                "flex h-12 w-12 items-center justify-center rounded-full text-base font-semibold shadow-xs",
                isGroup
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                  : "bg-muted text-foreground"
              )}
            >
              {contact.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={contact.avatar_url}
                  alt={displayName}
                  className="h-12 w-12 rounded-full object-cover"
                />
              ) : isGroup ? (
                <Users className="h-6 w-6" />
              ) : (
                initials
              )}
            </div>
            <div className="flex items-center justify-center gap-1 mt-2">
              <h3 className="text-xs font-semibold text-foreground truncate max-w-[200px]">
                {displayName}
              </h3>
              {isGroup && (
                <span className="shrink-0 rounded bg-emerald-500/10 px-1 py-0.2 text-[9px] font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  Grupo
                </span>
              )}
            </div>
            {contact.company && (
              <p className="text-[11px] text-muted-foreground truncate max-w-[200px]">{contact.company}</p>
            )}

            {/* Quick Handle / Copy Button */}
            <button
              onClick={handleCopyPhone}
              className="mt-1.5 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted/70 hover:text-foreground transition-colors"
              title="Copiar número"
            >
              {isGroup ? (
                <Users className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              ) : (
                <Phone className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              )}
              <span className="font-mono text-[11px]">{contactHandle(contact)}</span>
              {copied ? (
                <Check className="h-3 w-3 text-primary ml-0.5" />
              ) : (
                <Copy className="h-3 w-3 text-muted-foreground ml-0.5" />
              )}
            </button>
          </div>

          {/* SANFONA SECTION 1: SLA & Atendimento */}
          {conversation && (
            <div className="rounded-lg border border-border/70 bg-card overflow-hidden">
              <button
                type="button"
                onClick={() => toggleSection("sla")}
                className="flex w-full items-center justify-between p-2 text-xs font-semibold text-foreground hover:bg-muted/50 transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-primary" />
                  <span>SLA & Atendimento</span>
                </span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 text-muted-foreground transition-transform duration-200",
                    openSections.sla && "rotate-180"
                  )}
                />
              </button>

              {openSections.sla && (
                <div className="p-2 pt-0 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>Status:</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.2 text-[10px] font-medium uppercase",
                        conversation.status === "open" && "bg-primary/10 text-primary",
                        conversation.status === "pending" && "bg-amber-500/10 text-amber-600 dark:text-amber-400",
                        conversation.status === "closed" && "bg-muted text-muted-foreground"
                      )}
                    >
                      {conversation.status}
                    </span>
                  </div>

                  {conversation.waiting_since ? (
                    (() => {
                      const sla = computeSlaStatus(conversation.waiting_since);
                      return (
                        <div
                          className={cn(
                            "rounded border p-1.5 flex items-center justify-between text-[11px]",
                            sla.status === "breached" && "border-destructive/30 bg-destructive/10 text-destructive",
                            sla.status === "warning" && "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
                            sla.status === "ok" && "border-border bg-muted/40 text-foreground"
                          )}
                        >
                          <div className="flex items-center gap-1 font-medium">
                            {sla.status === "breached" ? (
                              <AlertOctagon className="h-3.5 w-3.5 shrink-0 text-destructive animate-pulse" />
                            ) : sla.status === "warning" ? (
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                            ) : (
                              <Timer className="h-3.5 w-3.5 shrink-0 text-primary" />
                            )}
                            <span>
                              {sla.status === "breached" ? "SLA Estourado" : sla.status === "warning" ? "Alerta" : "Aguardando"}
                            </span>
                          </div>
                          <span className="font-mono font-semibold">{sla.formattedElapsed}</span>
                        </div>
                      );
                    })()
                  ) : (
                    <div className="flex items-center justify-between rounded border border-border/60 bg-muted/30 px-2 py-1 text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                        Em dia
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* SANFONA SECTION 2: TAGS (Com Sanfona + Adicionar/Remover) */}
          <div className="rounded-lg border border-border/70 bg-card overflow-hidden">
            <div className="flex items-center justify-between p-2 hover:bg-muted/50 transition-colors">
              <button
                type="button"
                onClick={() => toggleSection("tags")}
                className="flex items-center gap-1.5 text-xs font-semibold text-foreground flex-1 text-left"
              >
                <TagIcon className="h-3.5 w-3.5 text-primary" />
                <span>{tSidebar("tags")}</span>
                <span className="rounded-full bg-muted-foreground/15 px-1.5 py-0.2 text-[10px] font-mono font-medium">
                  {tags.length}
                </span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 text-muted-foreground ml-auto transition-transform duration-200",
                    openSections.tags && "rotate-180"
                  )}
                />
              </button>

              {/* Botão de adicionar tag rápida */}
              {unassignedTags.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label="Adicionar tag"
                      title="Adicionar tag ao contato"
                      className="ml-1 flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-primary/10 hover:text-primary transition-colors"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44 text-xs">
                    {unassignedTags.map((tag) => (
                      <DropdownMenuItem
                        key={tag.id}
                        onClick={() => handleAddTag(tag.id)}
                        className="gap-2 cursor-pointer text-xs"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: tag.color }}
                        />
                        <span className="truncate">{tag.name}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            {openSections.tags && (
              <div className="p-2 pt-0">
                <div className="flex flex-wrap gap-1">
                  {tags.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground py-0.5">
                      {tSidebar("noTags")}
                    </p>
                  ) : (
                    tags.map((tag) => (
                      <span
                        key={tag.contact_tag_id}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition-all group"
                        style={{
                          backgroundColor: `${tag.color}20`,
                          color: tag.color,
                        }}
                      >
                        <span>{tag.name}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(tag.contact_tag_id)}
                          className="opacity-50 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 rounded-full p-0.5"
                          title="Remover tag"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* SANFONA SECTION 3: NEGÓCIOS (Deals) */}
          <div className="rounded-lg border border-border/70 bg-card overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection("deals")}
              className="flex w-full items-center justify-between p-2 text-xs font-semibold text-foreground hover:bg-muted/50 transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <DollarSign className="h-3.5 w-3.5 text-primary" />
                <span>{tSidebar("deals")}</span>
                <span className="rounded-full bg-muted-foreground/15 px-1.5 py-0.2 text-[10px] font-mono font-medium">
                  {deals.length}
                </span>
              </span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 text-muted-foreground transition-transform duration-200",
                  openSections.deals && "rotate-180"
                )}
              />
            </button>

            {openSections.deals && (
              <div className="p-2 pt-0 space-y-1.5">
                {deals.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground py-0.5">
                    {tSidebar("noDeals")}
                  </p>
                ) : (
                  deals.map((deal) => (
                    <div
                      key={deal.id}
                      className="rounded bg-muted/50 p-2 text-xs space-y-1"
                    >
                      <p className="font-medium text-foreground truncate">{deal.title}</p>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>
                          {deal.currency ?? "$"}
                          {deal.value.toLocaleString()}
                        </span>
                        {deal.stage && (
                          <span
                            className="rounded-full px-1.5 py-0.2 text-[9px]"
                            style={{
                              backgroundColor: `${deal.stage.color}20`,
                              color: deal.stage.color,
                            }}
                          >
                            {deal.stage.name}
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* SANFONA SECTION 4: NOTAS (Notes) */}
          <div className="rounded-lg border border-border/70 bg-card overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection("notes")}
              className="flex w-full items-center justify-between p-2 text-xs font-semibold text-foreground hover:bg-muted/50 transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <StickyNote className="h-3.5 w-3.5 text-primary" />
                <span>{tSidebar("notes")}</span>
                <span className="rounded-full bg-muted-foreground/15 px-1.5 py-0.2 text-[10px] font-mono font-medium">
                  {notes.length}
                </span>
              </span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 text-muted-foreground transition-transform duration-200",
                  openSections.notes && "rotate-180"
                )}
              />
            </button>

            {openSections.notes && (
              <div className="p-2 pt-0 space-y-2">
                <div className="flex gap-1.5">
                  <textarea
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder={tSidebar("addNotePlaceholder")}
                    rows={2}
                    className="flex-1 resize-none rounded border border-border bg-muted/60 p-1.5 text-xs text-foreground placeholder-muted-foreground outline-none focus:border-primary/50"
                  />
                  <Button
                    size="sm"
                    className="h-auto bg-primary px-2 hover:bg-primary/90"
                    onClick={handleAddNote}
                    disabled={!newNote.trim() || addingNote}
                    title="Salvar nota"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {notes.map((note) => (
                    <div
                      key={note.id}
                      className="rounded bg-muted/40 p-2 text-xs border border-border/40"
                    >
                      <p className="whitespace-pre-wrap text-[11px] text-foreground">
                        {note.note_text}
                      </p>
                      <p className="mt-1 text-[9px] text-muted-foreground">
                        {format(new Date(note.created_at), "dd/MM/yyyy HH:mm")}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </ScrollArea>
    </div>
  );
}
