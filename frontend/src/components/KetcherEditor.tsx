import type { Ketcher } from 'ketcher-core';
import { Editor } from 'ketcher-react';
import { StandaloneStructServiceProvider } from 'ketcher-standalone';
import 'ketcher-react/dist/index.css';

// Runs entirely in the browser; no structure leaves the platform while drawing.
const provider = new StandaloneStructServiceProvider();

export default function KetcherEditor({ onReady, onError }: { onReady: (ketcher: Ketcher) => void; onError: (message: string) => void }) {
  return (
    <div className="h-full w-full">
      <Editor
        staticResourcesUrl=""
        structServiceProvider={provider as never}
        errorHandler={(message: string) => onError(message)}
        onInit={(ketcher: Ketcher) => {
          (window as unknown as { ketcher: Ketcher }).ketcher = ketcher;
          onReady(ketcher);
        }}
      />
    </div>
  );
}
