<script>
  import { onMount } from "svelte";
  import Header from "./components/Header.svelte";
  import Icon from "./components/Icon.svelte";
  import LoadingCard from "./components/LoadingCard.svelte";
  import InstallTip from "./components/InstallTip.svelte";
  import LinkForm from "./components/LinkForm.svelte";
  import LocalFiles from "./components/LocalFiles.svelte";
  import Messages from "./components/Messages.svelte";
  import Player from "./components/Player.svelte";
  import Problem from "./components/Problem.svelte";
  import Queue from "./components/Queue.svelte";
  import ResumeCard from "./components/ResumeCard.svelte";
  import ShortcutCard from "./components/ShortcutCard.svelte";
  import SourcesSheet from "./components/SourcesSheet.svelte";
  import TargetCard from "./components/TargetCard.svelte";
  import { app, browseChannel, init, initPlayer } from "./state.svelte.js";

  const playing = $derived(app.queue[app.idx]);
  const view = $derived(app.target ? "loaded" : app.queue.length ? "playing" : "start");

  onMount(() => {
    initPlayer();
    init();
  });

  $effect(() => {
    document.title = app.queue.length && app.title ? `${app.title} · ypod` : "ypod";
  });

  $effect(() => {
    // The dock is fixed, so the page keeps room for it.
    document.body.classList.toggle("has-dock", app.queue.length > 0);
  });
</script>

<main data-view={view} data-ready={app.ready}>
  <Header onsources={() => (app.sourcesOpen = true)} />
  <LinkForm />
  <Problem onsources={() => (app.sourcesOpen = true)} />
  <LoadingCard />
  <TargetCard />
  <ResumeCard />
  {#if view === "start"}
    {#if !app.problem && !app.busy}
    <section>
      <p><strong>Paste a YouTube link, then tap Play.</strong></p>
      <p class="quiet">
        Videos, playlists and whole channels. Audio only, and it keeps playing when your screen is off.
      </p>
      {#if !app.sources.some((s) => s.type === "relay")}
        <p class="quiet" data-hint="relay">
          Free servers are often down.
          <button type="button" class="bare inline" onclick={() => (app.sourcesOpen = true)}>Connect your own relay</button>
          for dependable playback.
        </p>
      {/if}
    </section>
    {/if}
    <LocalFiles />
  {/if}
  <InstallTip />
  <!-- The player is fixed to the bottom edge; it sits before the long queue so keyboard users reach it first. -->
  <Player />
  {#if playing?.channelId && !app.target}
    <button type="button" class="more" data-action="more-playing" disabled={app.busy} onclick={() => browseChannel(playing.channelId, playing.author)}>
      <span>More from {playing.author || "this channel"}</span><Icon name="chevron" />
    </button>
  {/if}
  <Queue />
  <ShortcutCard />
  <footer class="quiet">
    ypod is open source. <a href="https://github.com/kasparsd/ypod" target="_blank" rel="noopener noreferrer">View on GitHub</a>
  </footer>
</main>
<Messages />
<SourcesSheet open={app.sourcesOpen} onclose={() => (app.sourcesOpen = false)} />
