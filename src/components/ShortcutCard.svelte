<script>
  // Ways to share a link to ypod, for the phone in the person's hand (both are shown anywhere else).
  // The Apple Shortcut is built and signed on a Mac (build-shortcut.sh) and committed to public/; its
  // disclosure offers it only in builds that include it, and says what to do until then.
  const href = "Play in ypod.shortcut";
  const included = __SHORTCUT__;
  const agent = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const android = /Android/u.test(agent);
  const apple =
    /iPhone|iPad|iPod/u.test(agent) ||
    (/Macintosh/u.test(agent) && typeof navigator !== "undefined" && navigator.maxTouchPoints > 1);
</script>

{#if !android || apple}
  <details class="shortcut" data-platform="apple">
    <summary>Share from iPhone, iPad or Mac</summary>
    {#if included}
      <p class="quiet">
        Add the Shortcut, then share any YouTube link to <strong>Play in ypod</strong>. ypod opens with
        the link loaded; tap Play.
      </p>
      <a class="button primary" href={href} download>Add Apple Shortcut</a>
    {:else}
      <p class="quiet">
        Add ypod to your Home Screen, copy a YouTube link, open ypod and tap <strong>Paste</strong>. A
        share-sheet Shortcut that does this in one step isn't available yet.
      </p>
    {/if}
  </details>
{/if}
{#if !apple || android}
  <details class="shortcut" data-platform="android">
    <summary>Share from Android</summary>
    <p class="quiet">
      Install ypod from your browser's menu (<strong>Install app</strong> or <strong>Add to Home screen</strong>).
      Then share a YouTube link to <strong>ypod</strong>, and long-press the icon for <strong>Paste a link</strong>.
    </p>
  </details>
{/if}
