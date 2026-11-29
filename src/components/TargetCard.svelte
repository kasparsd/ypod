<script>
  import { app, clearTarget, playTarget } from "../state.svelte.js";
  import { clock } from "../lib/url.js";

  const target = $derived(app.target);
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
    <div class="s">{kind}</div>
    <div class="t">{target.title || target.items[0]?.id}</div>
    {#if meta}<div class="s">{meta}</div>{/if}
    {#if target.t}<div class="s">Starts at {clock(target.t)}</div>{/if}
    <div class="actions">
      <button type="button" class="primary" data-action="play" onclick={() => playTarget("now")}>
        <span>Play</span>
      </button>
      {#if queued}
        <button type="button" data-action="next" onclick={() => playTarget("next")}>Play next</button>
        <button type="button" data-action="enqueue" onclick={() => playTarget("end")}>Add to queue</button>
      {/if}
      <button type="button" class="quiet" data-action="dismiss" onclick={clearTarget}>Clear</button>
    </div>
  </section>
{/if}
