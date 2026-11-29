<script>
  // The Apple Shortcut is built and signed on a Mac (build-shortcut.sh) and committed to public/.
  // The disclosure shows only in builds that include it.
  const href = "Play in ypod.shortcut";
  const included = __SHORTCUT__;
</script>

{#if included}
  <details class="shortcut">
    <summary>Add the Apple Shortcut</summary>
    <p class="quiet">
      On iPhone, iPad or Mac, add the Shortcut, then share any YouTube link to <strong>Play in ypod</strong>.
      ypod opens with the link loaded; tap Play.
    </p>
    <a class="button primary" href={href} download>Add Apple Shortcut</a>
  </details>
{/if}
<details class="shortcut">
  <summary>Share from Android</summary>
  <p class="quiet">
    Install ypod from your browser's menu (<strong>Install app</strong> or <strong>Add to Home screen</strong>).
    Then share a YouTube link to <strong>ypod</strong>, and long-press the icon for <strong>Paste a link</strong>.
  </p>
</details>
