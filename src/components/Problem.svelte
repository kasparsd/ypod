<script>
  import { app, retry } from "../state.svelte.js";

  let { onsources } = $props();
  const problem = $derived(app.problem);
</script>

<div class="slot" aria-live="assertive">
  {#if problem}
    <div class="problem" role="alert">
      <p><strong>{problem.title}</strong> {problem.text}</p>
      {#if problem.steps.length || problem.detail}
        <details>
          <summary>What to do</summary>
          {#if problem.steps.length}
            <ul>
              {#each problem.steps as step (step)}
                <li>{step}</li>
              {/each}
            </ul>
          {/if}
          {#if problem.detail}<p class="quiet">{problem.detail}</p>{/if}
        </details>
      {/if}
      {#if (problem.retry && (problem.again || app.input)) || problem.settings}
        <div class="row">
          {#if problem.retry && (problem.again || app.input)}
            <button type="button" data-action="retry" onclick={retry}>Try again</button>
          {/if}
          {#if problem.settings}
            <button type="button" data-action="sources" onclick={onsources}>Settings</button>
          {/if}
        </div>
      {/if}
    </div>
  {/if}
</div>
