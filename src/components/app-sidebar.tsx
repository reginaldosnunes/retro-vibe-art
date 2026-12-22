import { useRef, useState } from "react";
import {
  Camera,
  ChevronRight,
  Download,
  Ellipsis,
  ExternalLink,
  FolderOpen,
  Gamepad2,
  MonitorPlay,
  Trash2,
  Upload, RotateCcw, Save, SlidersHorizontal, Tv } from "lucide-react";

import { AspectControl } from "@/components/aspect-control";
import { CameraControls } from "@/components/camera-controls";
import { EmulatorControls } from "@/components/emulator-controls";
import { ScreenControls } from "@/components/screen-controls";
import { VideoControls } from "@/components/video-controls";
import { LanguageSwitch } from "@/components/language-switch";
import { GithubIcon } from "@/components/github-icon";
import { ControlRow } from "@/components/control-row";
import { SaveProfileDialog } from "@/components/save-profile-dialog";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar";
import { CONTROL_GROUPS, type ControlDef } from "@/engine/controls";
import { engine, type ProfileEntry } from "@/engine/engine";
import { useEngine } from "@/engine/use-engine";
import { ROM_ACCEPT, SYSTEMS } from "@/emulators";
import { hasKey, t } from "@/i18n";
import { COMMUNITY_THEMES_URL, REPO_URL, UPSTREAM_URL } from "@/lib/links";

// Controles que mudariam o tamanho do canvas no meio de uma gravação.
const LOCKED_WHILE_EXPORTING = new Set(["outputSize", "fullscreenRes"]);

const OPACITY_CONTROL: ControlDef = {
  target: "output",
  key: "effectOpacity",
  type: "range",
  label: "profile.opacity",
  hint: "profile.opacityHint",
};

/** Nome exibido de um grupo de perfis (os ids salvos seguem em português). */
const groupLabel = (group: string) => {
  const key = `profileGroup.${group}`;
  return hasKey(key) ? t(key) : group;
};

function groupProfiles(profiles: ProfileEntry[]) {
  const groups = new Map<string, ProfileEntry[]>();
  for (const p of profiles) {
    if (!groups.has(p.group)) groups.set(p.group, []);
    groups.get(p.group)!.push(p);
  }
  return [...groups.entries()];
}

export function AppSidebar() {
  const state = useEngine();
  const { state: sidebarState, isMobile, setOpen } = useSidebar();
  const collapsed = sidebarState === "collapsed" && !isMobile;
  const fileRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const romRef = useRef<HTMLInputElement>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(CONTROL_GROUPS.map((g) => [g.id, g.defaultOpen])),
  );

  // No modo ícone, clicar num grupo expande o painel já com o grupo aberto.
  const expandTo = (id: string) => {
    setOpenGroups((g) => ({ ...g, [id]: true }));
    setOpen(true);
    setTimeout(() => document.getElementById(`group-${id}`)?.scrollIntoView({ block: "start", behavior: "smooth" }), 220);
  };

  const isLocked = (c: ControlDef) => state.exporting && LOCKED_WHILE_EXPORTING.has(c.key);
  const cameraOn = state.source?.kind === "camera";
  const emulatorOn = state.source?.kind === "emulator";
  const screenOn = state.source?.kind === "screen";
  const systemNames = SYSTEMS.map((s) => s.name).join(", ");
  const profileName = state.profiles.find((p) => p.id === state.profileId)?.name ?? "—";
  const importedCount = state.profiles.filter((p) => p.group === "Importados").length;
  const currentImported = engine.isImported(state.profileId);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-1 py-1.5">
          <div className="bg-primary/15 text-primary flex size-8 shrink-0 items-center justify-center rounded-md shadow-[0_0_12px_-2px_var(--primary)]">
            <Tv className="size-4" />
          </div>
          <div className="grid leading-tight group-data-[collapsible=icon]:hidden">
            <span className="font-mono text-sm font-bold tracking-[0.25em]">
              <span className="text-primary drop-shadow-[0_0_6px_var(--primary)]">RETRO</span>VIBE
              <span className="text-muted-foreground ml-1.5 text-[10px] tracking-[0.3em]">ART</span>
            </span>
            <span className="font-retro text-primary/75 text-[15px] leading-4 drop-shadow-[0_0_4px_var(--primary)]">
              {t("app.tagline")}
              <span aria-hidden className="motion-safe:animate-blink ml-0.5 inline-block h-[0.8em] w-[0.5em] translate-y-[0.1em] bg-current" />
            </span>
          </div>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            title={t("app.sourceCode")}
            aria-label={t("app.sourceCode")}
            className="text-muted-foreground hover:text-foreground hover:bg-sidebar-accent focus-visible:ring-ring/50 ml-auto rounded-md p-1.5 transition-colors outline-none focus-visible:ring-[3px] group-data-[collapsible=icon]:hidden"
          >
            <GithubIcon className="size-4" />
          </a>
        </div>
      </SidebarHeader>

      {/* ScrollArea no lugar da barra nativa. O Radix envolve o conteúdo num div display:table,
          que cresceria na horizontal com textos longos; forçamos display:block. */}
      <SidebarContent className="gap-0 overflow-hidden">
        <ScrollArea className="min-h-0 flex-1" viewportClassName="[&>div]:block!">
          <div className="flex flex-col gap-2">
            {/* Abrir arquivo */}
            <SidebarGroup className="pb-0">
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip={t("source.open")}
                    disabled={state.exporting}
                    onClick={() => fileRef.current?.click()}
                    className="border-sidebar-border h-10 border border-dashed group-data-[collapsible=icon]:border-0"
                  >
                    <FolderOpen />
                    <span>{t("source.openEllipsis")}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip={cameraOn ? t("source.cameraOn") : t("source.useCamera")}
                    isActive={cameraOn}
                    disabled={state.exporting || !state.ready}
                    onClick={() => (cameraOn ? setOpen(true) : engine.openCamera())}
                    className="h-9 data-[active=true]:text-primary"
                  >
                    <Camera />
                    <span>{cameraOn ? t("source.cameraOn") : t("source.useCamera")}</span>
                    {cameraOn && <span className="bg-destructive ml-auto size-2 animate-pulse rounded-full" />}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
              {state.source?.kind === "video" && !collapsed && <VideoControls />}
              {cameraOn && !collapsed && <CameraControls />}
              {engine.canCaptureScreen && (
                <SidebarMenu className="mt-1">
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      tooltip={screenOn ? t("source.screenOn") : t("source.captureTooltip")}
                      isActive={screenOn}
                      disabled={state.exporting || !state.ready}
                      onClick={() => (screenOn ? setOpen(true) : engine.openScreen())}
                      className="h-9 data-[active=true]:text-primary"
                    >
                      <MonitorPlay />
                      <span>{screenOn ? t("source.screenOn") : t("source.capture")}</span>
                      {screenOn && <span className="bg-destructive ml-auto size-2 animate-pulse rounded-full" />}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              )}
              {screenOn && !collapsed && <ScreenControls />}
              <SidebarMenu className="mt-1">
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip={emulatorOn ? t("source.emulatorOn") : t("source.playTooltip", { systems: systemNames })}
                    isActive={emulatorOn}
                    disabled={state.exporting || !state.ready}
                    onClick={() => (emulatorOn ? setOpen(true) : romRef.current?.click())}
                    className="h-9 data-[active=true]:text-primary"
                  >
                    <Gamepad2 />
                    <span>{emulatorOn ? t("source.emulatorOn") : t("source.play", { systems: systemNames })}</span>
                    {emulatorOn && <span className="bg-primary ml-auto size-2 rounded-full" />}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
              {emulatorOn && !collapsed && <EmulatorControls onChangeRom={() => romRef.current?.click()} />}
              <input
                ref={romRef}
                type="file"
                hidden
                accept={ROM_ACCEPT}
                onChange={(e) => {
                  engine.openFiles([...(e.target.files ?? [])]).then(() => (e.target.value = ""));
                }}
              />
              <input
                ref={fileRef}
                type="file"
                hidden
                multiple
                accept={`image/*,video/*,.json,application/json,${ROM_ACCEPT}`}
                onChange={(e) => {
                  engine.openFiles([...(e.target.files ?? [])]).then(() => (e.target.value = ""));
                }}
              />
              {!collapsed && <AspectControl />}
            </SidebarGroup>

            {/* Perfil */}
            {collapsed ? (
              <SidebarGroup className="py-0">
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton tooltip={t("profile.tooltip", { name: profileName })} onClick={() => setOpen(true)}>
                      <SlidersHorizontal />
                      <span>{t("profile.section")}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroup>
            ) : (
              <SidebarGroup>
                <SidebarGroupLabel className="tracking-wider uppercase">{t("profile.section")}</SidebarGroupLabel>
                <SidebarGroupContent className="grid gap-2 px-2">
                  <Select
                    value={state.profileId ?? undefined}
                    onValueChange={(id) => engine.selectProfile(id)}
                    disabled={state.exporting || !state.ready}
                  >
                    <SelectTrigger
                      className="w-full"
                      title={t("profile.selectHint")}
                      onKeyDown={(e) => {
                        // preventDefault impede o Radix de abrir a lista (ele ignora eventos já tratados).
                        if (e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
                        e.preventDefault();
                        engine.stepProfile(e.key === "ArrowDown" ? 1 : -1);
                      }}
                    >
                      <SelectValue placeholder={t("profile.loading")} />
                    </SelectTrigger>
                    <SelectContent className="max-h-96">
                      {groupProfiles(state.profiles).map(([group, items]) => (
                        <SelectGroup key={group}>
                          <SelectLabel>{groupLabel(group)}</SelectLabel>
                          {items.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      ))}
                    </SelectContent>
                  </Select>
                  <ControlRow control={OPACITY_CONTROL} state={state} />
                  <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
                    <Button variant="outline" size="sm" onClick={() => engine.resetProfile()} title={t("profile.restoreHint")}>
                      <RotateCcw /> {t("profile.restore")}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setSaveOpen(true)} title={t("profile.saveHint")}>
                      <Save /> {t("profile.save")}
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" size="sm" className="px-2" aria-label={t("profile.manage")} title={t("profile.manage")}>
                          <Ellipsis />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-60">
                        <DropdownMenuLabel>{t("profile.importedHeader", { count: importedCount })}</DropdownMenuLabel>
                        <DropdownMenuItem
                          variant="destructive"
                          disabled={!currentImported || state.exporting}
                          onSelect={() => state.profileId && engine.deleteImported(state.profileId)}
                        >
                          <Trash2 />
                          {currentImported ? (
                            <span className="truncate">{t("profile.delete", { name: profileName })}</span>
                          ) : (
                            t("profile.deleteOnlyImported")
                          )}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem disabled={!importedCount} onSelect={() => engine.exportImported()}>
                          <Download /> {t("profile.exportAll")}
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={state.exporting} onSelect={() => importRef.current?.click()}>
                          <Upload /> {t("profile.import")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <input
                      ref={importRef}
                      type="file"
                      hidden
                      multiple
                      accept=".json,application/json"
                      onChange={(e) => {
                        engine.openFiles([...(e.target.files ?? [])]).then(() => (e.target.value = ""));
                      }}
                    />
                  </div>
                  <a
                    href={COMMUNITY_THEMES_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={t("profile.communityHint")}
                    className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 self-start rounded-sm text-[11px] underline-offset-2 outline-none hover:underline focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                  >
                    {t("profile.community")} <ExternalLink className="size-3" />
                  </a>
                </SidebarGroupContent>
              </SidebarGroup>
            )}

            <SidebarSeparator />

            {/* Grupos de controles */}
            {CONTROL_GROUPS.map((g) =>
              collapsed ? (
                <SidebarGroup key={g.id} className="py-0">
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuButton tooltip={t(g.title)} onClick={() => expandTo(g.id)}>
                        <g.icon />
                        <span>{t(g.title)}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </SidebarMenu>
                </SidebarGroup>
              ) : (
                <Collapsible
                  key={g.id}
                  open={openGroups[g.id]}
                  onOpenChange={(open) => setOpenGroups((s) => ({ ...s, [g.id]: open }))}
                  className="group/collapsible"
                >
                  <SidebarGroup id={`group-${g.id}`} className="py-1">
                    <SidebarGroupLabel
                      asChild
                      className="hover:bg-sidebar-accent hover:text-sidebar-accent-foreground cursor-pointer tracking-wider uppercase"
                    >
                      <CollapsibleTrigger>
                        <g.icon className="mr-2" />
                        {t(g.title)}
                        <ChevronRight className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-90" />
                      </CollapsibleTrigger>
                    </SidebarGroupLabel>
                    <CollapsibleContent>
                      <SidebarGroupContent className="px-2 pt-1">
                        {g.controls.map((c) => (
                          <ControlRow key={c.key} control={c} state={state} disabled={isLocked(c)} />
                        ))}
                      </SidebarGroupContent>
                    </CollapsibleContent>
                  </SidebarGroup>
                </Collapsible>
              ),
            )}
          </div>
        </ScrollArea>
      </SidebarContent>

      <SidebarFooter className="group-data-[collapsible=icon]:hidden">
        <p className="text-muted-foreground px-2 text-[11px]">{t("footer.shortcuts")}</p>
        <p className="text-muted-foreground px-2 text-[11px] [&_a]:underline-offset-2 [&_a:hover]:text-foreground [&_a:hover]:underline">
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
            {t("footer.source")}
          </a>{" "}
          {t("footer.basedOn")}{" "}
          <a href={UPSTREAM_URL} target="_blank" rel="noopener noreferrer">
            cool-retro-term
          </a>
        </p>
        <LanguageSwitch className="px-1" />
      </SidebarFooter>
      <SidebarRail />
      <SaveProfileDialog open={saveOpen} onOpenChange={setSaveOpen} />
    </Sidebar>
  );
}
