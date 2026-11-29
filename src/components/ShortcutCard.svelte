<script>
  // Help on sharing a link to ypod: two questions, always present, always collapsed, the same on every
  // screen and every device (the phone in the person's hand only decides which comes first). The Apple
  // Shortcut is built and signed on a Mac (build-shortcut.sh) and committed to public/; the iPhone answer
  // offers it in builds that include it, and says what to do until then.
  const href = "Play in ypod.shortcut";
  const included = __SHORTCUT__;
  const agent = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const androidFirst = /Android/u.test(agent);
</script>

{#snippet apple()}
  <details data-platform="apple">
    <summary>How do I share a link from my iPhone, iPad or Mac?</summary>
    {#if included}
      <p class="quiet">
        Add the Shortcut, then share any YouTube link to <strong>Play in ypod</strong>. ypod opens with the
        link loaded; tap Play.
      </p>
      <a class="button" href={href} download>Add Apple Shortcut</a>
    {:else}
      <p class="quiet">
        Add ypod to your Home Screen, copy a YouTube link, open ypod and tap <strong>Paste</strong>. A
        share-sheet Shortcut that does this in one step isn't available yet.
      </p>
    {/if}
  </details>
{/snippet}

{#snippet android()}
  <details data-platform="android">
    <summary>How do I share a link from Android?</summary>
    <p class="quiet">
      Install ypod from your browser's menu (<strong>Install app</strong> or <strong>Add to Home screen</strong>).
      Then share a YouTube link to <strong>ypod</strong>, and long-press the icon for <strong>Paste a link</strong>.
    </p>
  </details>
{/snippet}

<section aria-label="Help" class="help">
  {#if androidFirst}
    {@render android()}
    {@render apple()}
  {:else}
    {@render apple()}
    {@render android()}
  {/if}
</section>
