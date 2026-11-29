<script>
  import { app, clearTarget, playTarget } from "../state.svelte.js";
  import { clock } from "../lib/url.js";

  let play = $state();
  const target = $derived(app.target);

  // Once a link has been read, the next thing to do is Play: keyboard and screen reader users land on it.
  $effect(() => {
    if (target) play?.focus();
  });
  const queued = $derived(app.queue.length > 0);
  const kind = $derived(
    target?.kind === "video" ? "Video" : target?.kind === "channel" ? "Channel" : "Playlist",
  );
  const meta = $derived(
    target?.kind === "video"
      ? [target.author, target.duration ? clock(target.duration) : ""].filter(Boolean).join(" · ")
      : `${target?.count ?? 0} videos`,
  );
</script>

{#if target}
  <section class="card target" aria-label="Loaded link" data-kind={target.kind}>
    <p class="quiet">{kind}</p>
    <h2>{target.title || target.items[0]?.id}</h2>
    {#if meta}<p class="quiet">{meta}</p>{/if}
    {#if target.t}<p class="quiet">Starts at {clock(target.t)}</p>{/if}
    <button type="button" class="primary" data-action="play" bind:this={play} onclick={() => playTarget("now")}>Play</button>
    <div class="actions">
      {#if queued}
        <button type="button" data-action="next" onclick={() => playTarget("next")}>Play next</button>
        <button type="button" data-action="enqueue" onclick={() => playTarget("end")}>Add to queue</button>
      {/if}
      <button type="button" data-action="dismiss" onclick={clearTarget}>Clear</button>
    </div>
  </section>
{/if}
