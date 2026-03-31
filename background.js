chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status !== "loading" || !/^https?:/.test(tab.url)) return;

  try {
    const url = new URL(tab.url);
    const { sitePreferences } = await chrome.storage.local.get(
      "sitePreferences"
    );
    const savedLabel = sitePreferences?.[url.origin]?.label;

    chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      args: [savedLabel || "", url.origin],
      func: (initialLabel, origin) => {
        document.documentElement.dataset.audioOutputLabel = initialLabel;
       
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
          if (request.action === "applySink") {
            document.documentElement.dataset.audioOutputLabel = request.label;
            sendResponse(true);
          }
          return true; 
        });
      },
    });

    chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      world: "MAIN",
      func: () => {

        const queryShadowSelectorAll = (selectors, root = document) => {
          const getShadowRoots = (el) => {
            const elements = [el, ...el.querySelectorAll("*")];
            return elements
              .filter((ce) => Boolean(ce.shadowRoot))
              .flatMap((ce) => [
                ce.shadowRoot,
                ...getShadowRoots(ce.shadowRoot),
              ]);
          };
          const shadowRoots = getShadowRoots(root);
          const results = [];
          shadowRoots.forEach((shadow) => {
            const elements = shadow.querySelectorAll(":host *");
            if (elements) {
              elements.forEach((el) => results.push(el));
            }
          });
          return results.filter((r) => r.matches(selectors));
        };

        const getCurrentDevice = async () => {
          try {
            const currentLabel =
              document.documentElement.dataset.audioOutputLabel;
            if (!currentLabel) return null;

            const devices = await navigator.mediaDevices.enumerateDevices();
            return devices.find(
              (d) => d.kind === "audiooutput" && d.label === currentLabel
            );
          } catch {
            return null;
          }
        };

        const applySink = async (el) => {
          if (el?.sourceOfAudioContext) {
            return;
          }

          const device = await getCurrentDevice();
          if (!device) return;
          const id = device.deviceId;
          if (el && typeof el.setSinkId === "function") {
            try {
              await el.setSinkId(id);
            } catch {}
          }
        };

        const applyToAllDOMElements = () => {
          document
            .querySelectorAll("audio,video")
            .forEach((el) => applySink(el));
          try {
            queryShadowSelectorAll("audio,video").forEach((el) =>
              applySink(el)
            );
          } catch {}
        };

        const applySinkToEverything = async () => {
          const device = await getCurrentDevice();
          if (!device) return;
          const id = device.deviceId;

          applyToAllDOMElements();

          const event = new CustomEvent("apply-audio-sink", {
            detail: { deviceId: id },
          });
          document.dispatchEvent(event);
        };

        applySinkToEverything();

        const observer = new MutationObserver(() => applyToAllDOMElements());
        observer.observe(document.body, {
          childList: true,
          subtree: true,
        });

        const originalAttachShadow = Element.prototype.attachShadow;
        Element.prototype.attachShadow = function (...args) {
          const shadowRoot = originalAttachShadow.apply(this, args);
          const shadowObserver = new MutationObserver(() =>
            applyToAllDOMElements()
          );
          shadowObserver.observe(shadowRoot, {
            childList: true,
            subtree: true,
          });
          setTimeout(() => {
            shadowRoot
              .querySelectorAll("audio,video")
              .forEach((el) => applySink(el));
          }, 100);
          return shadowRoot;
        };

        document.addEventListener(
          "play",
          (e) => {
            if (e.target.tagName === "AUDIO" || e.target.tagName === "VIDEO") {
              applySink(e.target);
            }
          },
          true
        );

        const originalAudio = window.Audio;
        window.Audio = function (...args) {
          const el = new originalAudio(...args);

          getCurrentDevice().then((device) => {
            if (device && el.setSinkId) {
              el.setSinkId(device.deviceId).catch(() => {});
            }
          });

          document.addEventListener("apply-audio-sink", async (e) => {
            const id = e.detail.deviceId;
            if (el && typeof el.setSinkId === "function") {
              try {
                await el.setSinkId(id);
              } catch {}
            }
          });
          return el;
        };

        const OriginalAudioContext = window.AudioContext;
        window.AudioContext = class extends OriginalAudioContext {
          constructor(...args) {
            super(...args);
            const ctx = this;

            getCurrentDevice().then((device) => {
              if (device && ctx.setSinkId) {
                ctx.setSinkId(device.deviceId).catch(() => {});
              }
            });

            document.addEventListener("apply-audio-sink", async (e) => {
              const id = e.detail.deviceId;
              if (ctx && typeof ctx.setSinkId === "function") {
                try {
                  await ctx.setSinkId(id);
                } catch {}
              }
            });

const origCreateMediaElementSource = ctx.createMediaElementSource;
            
            ctx.createMediaElementSource = function (el) {
              el.sourceOfAudioContext = true; 
              
              getCurrentDevice().then((device) => {
                if (device && ctx.setSinkId) {
                  ctx.setSinkId(device.deviceId).catch(() => {});
                }
              });

              return origCreateMediaElementSource.call(this, el);
            };
            const origCreateMediaStreamSource = ctx.createMediaStreamSource;
            ctx.createMediaStreamSource = function (...args) {
              getCurrentDevice().then((device) => {
                if (device && ctx.setSinkId) {
                  ctx.setSinkId(device.deviceId).catch(() => {});
                }
              });
              return origCreateMediaStreamSource.apply(this, args);
            };

            const origCreateMediaStreamDestination =
              ctx.createMediaStreamDestination;
            ctx.createMediaStreamDestination = function (...args) {
              getCurrentDevice().then((device) => {
                if (device && ctx.setSinkId) {
                  ctx.setSinkId(device.deviceId).catch(() => {});
                }
              });
              return origCreateMediaStreamDestination.apply(this, args);
            };
          }
        };

        const originalPlay = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = async function (...args) {
          const device = await getCurrentDevice();
          if (device && this.setSinkId) {
            await this.setSinkId(device.deviceId).catch(() => {});
          }
          return originalPlay.apply(this, args);
        };

        const settingObserver = new MutationObserver((mutations) => {
          for (const mutation of mutations) {
            if (
              mutation.type === "attributes" &&
              mutation.attributeName === "data-audio-output-label"
            ) {
              applySinkToEverything();
            }
          }
        });

        settingObserver.observe(document.documentElement, {
          attributes: true,
        });
      },
    });
  } catch (err) {
    console.error("Auto-apply failed:", err);
  }
});
