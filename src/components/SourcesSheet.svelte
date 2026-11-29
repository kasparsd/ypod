<script>
  import {
    addSource,
    app,
    checkSource,
    probeServer,
    removeSource,
    selectSource,
    sourceList,
  } from "../state.svelte.js";
  import { asProblem } from "../lib/problem.js";
  import Icon from "./Icon.svelte";
  import Sheet from "./Sheet.svelte";

  let { open, onclose } = $props();
  let server = $state("");
  let token = $state("");
  let found = $state(null); // the detected server, when a relay is waiting for its token
  let problem = $state(null);
  let working = $state(false);
  let notice = $state("");
  let checking = $state(null); // id of the source being checked
  let confirming = $state(null); // id of the source whose removal is being confirmed
  let tokenInput = $state();

  const sources = $derived(sourceList());
  const tokenRefused = $derived(problem?.code === "unauthorized");
  const healthOf = (source) => (source.pool ? app.health[source.id] : source.health);
  const status = (source) => {
    const health = healthOf(source);
    if (!health) return "Not tested yet";
    return health.ok ? (health.note ? `Answers · ${health.note}` : "Answers") : "Not responding";
  };
  const kind = (source) =>
    source.pool ? "Shared servers found online" : source.type === "relay" ? "Your relay" : "Invidious server";

  // The token field appears once the address is known to be a relay: the person goes straight to it.
  $effect(() => {
    if (found?.type === "relay") tokenInput?.focus();
  });

  function reset() {
    server = "";
    token = "";
    found = null;
    problem = null;
  }

  async function connect(event) {
    event.preventDefault();
    problem = null;
    notice = "";
    working = true;
    try {
      found ??= await probeServer(server);
      if (found.type === "relay" && !token.trim()) return; // the token field appears next
      const label = new URL(found.origin).host;
      await addSource(found, token);
      reset();
      notice = `Connected to ${label}.`;
    } catch (error) {
      problem = asProblem(error);
    } finally {
      working = false;
    }
  }

  async function check(id) {
    checking = id;
    await checkSource(id);
    checking = null;
  }

  async function remove(source) {
    await removeSource(source.id);
    confirming = null;
    notice = `Removed ${source.label}.`;
  }
</script>

<Sheet {open} title="Settings" {onclose}>
  <h3>Audio source</h3>
  <p class="quiet">
    Where ypod gets its audio. Connect your own relay for something dependable; the free servers are
    shared and often down.
  </p>
  <p role="status" class="quiet" aria-live="polite">{notice}</p>
  <ul class="list rows" data-testid="sources">
    {#each sources as source (source.id)}
      <li data-source={source.id} class:confirm={confirming === source.id}>
        {#if confirming === source.id}
          <p>Remove {source.label}?</p>
          <button type="button" data-action="cancel-remove" onclick={() => (confirming = null)}>Cancel</button>
          <button type="button" class="destructive" data-action="confirm-remove" onclick={() => remove(source)}>Remove</button>
        {:else}
          <button
            type="button"
            class="pick"
            data-action="select-source"
            aria-current={source.id === app.selected ? "true" : undefined}
            onclick={() => selectSource(source.id)}
          >
            <span class="mark" aria-hidden="true">{#if source.id === app.selected}<Icon name="check" />{/if}</span>
            <span class="label">
              <span class="name">{source.label}</span>
              <span class="quiet">{kind(source)} · {status(source)}</span>
            </span>
          </button>
          <button
            type="button"
            data-action="check-source"
            aria-label={`Check ${source.label}`}
            disabled={checking === source.id}
            onclick={() => check(source.id)}
          >
            {checking === source.id ? "Checking…" : "Check"}
          </button>
          {#if !source.pool}
            <button
              type="button"
              class="destructive"
              data-action="remove-source"
              aria-label={`Remove ${source.label}`}
              onclick={() => (confirming = source.id)}
            >
              Remove
            </button>
          {/if}
        {/if}
      </li>
    {/each}
  </ul>

  <form onsubmit={connect} novalidate>
    <label for="server">Add a server</label>
    <p class="quiet" id="server-help">
      A relay is a small server you run at home; it plays YouTube for you, reliably. Enter its address,
      then the access token you set.
      <a href="https://github.com/kasparsd/ypod/blob/main/docs/relay.md" target="_blank" rel="noopener noreferrer">How to run one</a>
    </p>
    <input
      id="server"
      bind:value={server}
      oninput={() => {
        found = null;
        notice = "";
      }}
      type="text"
      inputmode="url"
      autocomplete="off"
      autocapitalize="off"
      autocorrect="off"
      spellcheck="false"
      placeholder="relay.example.com"
      aria-describedby={problem && !tokenRefused ? "server-help server-problem" : "server-help"}
      aria-invalid={problem && !tokenRefused ? "true" : undefined}
    />
    {#if found?.type === "relay"}
      <label for="token">Access token for {new URL(found.origin).host}</label>
      <input
        id="token"
        bind:this={tokenInput}
        bind:value={token}
        type="password"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        aria-describedby={tokenRefused ? "server-problem" : undefined}
        aria-invalid={tokenRefused ? "true" : undefined}
      />
    {/if}
    {#if problem}
      <div class="problem" role="alert" id="server-problem">
        <p><strong>{problem.title}</strong> {problem.text}</p>
        {#if problem.steps.length}
          <details>
            <summary>What to do</summary>
            <ul>{#each problem.steps as step (step)}<li>{step}</li>{/each}</ul>
            {#if problem.detail}<p class="quiet">{problem.detail}</p>{/if}
          </details>
        {/if}
      </div>
    {/if}
    <button type="submit" class="primary" data-action="connect" disabled={working || !server.trim()}>
      {working ? "Connecting…" : found?.type === "relay" ? "Connect" : "Add"}
    </button>
  </form>
</Sheet>
