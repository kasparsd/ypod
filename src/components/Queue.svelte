<script>
  import { app, playAt } from "../state.svelte.js";
  let list = $state();

  $effect(() => {
    app.idx;
    list?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  });
</script>

{#if app.queue.length > 1}
  <details class="up">
    <summary>Up next · {app.idx + 1} of {app.queue.length}</summary>
    <ol class="list queue" bind:this={list}>
      {#each app.queue as item, i (item.id + i)}
        <li>
          <button
            type="button"
            data-action="queue-item"
            aria-current={i === app.idx ? "true" : undefined}
            onclick={() => playAt(i)}
          >
            {item.title || item.id}
          </button>
        </li>
      {/each}
    </ol>
  </details>
{/if}
