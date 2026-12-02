# Fieldwork — Image classifier

A private, browser-based photo studio for exploring what MobileNet v2 sees. Build a multi-image session, compare guesses, and collect shareable discoveries.

The landing page introduces the experience as a short field guide: a gently animated Three.js botanical specimen, a three-step story, then the classifier studio. A CSS illustration remains visible if WebGL or the Three.js CDN is unavailable. Motion pauses when the hero leaves view and is omitted for reduced-motion preferences.

## Run locally

The project has no build step or package dependencies. Serve this folder over HTTP (rather than opening `index.html` directly), for example:

```sh
python -m http.server 8000
```

Then open `http://localhost:8000`.

## In the studio

- Add up to 12 images at once by file picker, drag-and-drop, clipboard paste, or camera capture. Images must be under 20 MB each.
- Browse each photo's top 4, 6, or 10 ImageNet guesses.
- Compare two classified photos side by side and see labels the model has in common.
- Save up to 30 discoveries to a searchable collection on this device.
- Export a complete session report or your saved collection as CSV, and create a shareable PNG card.
- Download and restore a versioned JSON backup of your private collection on this device.
- Switch between light and dark themes. Keyboard shortcuts: `⌘/Ctrl + U` to upload, `/` to search, `←` / `→` to navigate the session, `⌘/Ctrl + Shift + S` to share, and `?` for the shortcut guide.

## Model and privacy

Three.js, TensorFlow.js, and MobileNet are loaded from jsDelivr. The pretrained classifier is fetched from TensorFlow's public model storage the first time an image is classified. Inference runs in the browser; original photos are not uploaded. Saved collection cards (small thumbnails and prediction labels) are stored in this browser's local storage and can be cleared from the app or backed up to a JSON file. Restoring a backup merges discoveries by ID and validates its version and entries before changing local data. An internet connection is required to load the libraries, hero scene, and model.

MobileNet is trained on ImageNet and recognizes 1,000 categories. Its predictions can be uncertain or miss context, so treat them as suggestions rather than facts.
