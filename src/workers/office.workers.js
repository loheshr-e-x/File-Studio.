let zetajs;
let css;
let desktop;
const documents = new Map();
let activeTabId = null;

function activateDocument(tabId) {
  const document = documents.get(tabId);
  if (!document) return;
  activeTabId = tabId;
  document.controller.getFrame().activate();
}

function dispatch(tabId, unoUrl) {
  const document = documents.get(tabId);
  if (!document) return;
  const urlParam = { val: new css.util.URL({ Complete: unoUrl }) };
  css.util.URLTransformer.create(zetajs.getUnoComponentContext()).parseStrict(urlParam);
  const command = document.controller.queryDispatch(urlParam.val, '_self', 0);
  command.dispatch(urlParam.val, []);
}

function loadDocument(tabId, path, activate) {
  try {
    const model = desktop.loadComponentFromURL(`file://${path}`, '_blank', 0, []);
    documents.set(tabId, { model, controller: model.getCurrentController(), path });
    if (activate || activeTabId === null) activateDocument(tabId);
    zetajs.mainPort.postMessage({ cmd: 'document_ready', tabId });
  } catch (error) {
    zetajs.mainPort.postMessage({ cmd: 'office_error', tabId, error: String(error) });
  }
}

Module.zetajs.then((officeZetajs) => {
  zetajs = officeZetajs;
  css = zetajs.uno.com.sun.star;
  desktop = css.frame.Desktop.create(zetajs.getUnoComponentContext());

  zetajs.mainPort.onmessage = (event) => {
    const { cmd, tabId, path, command, activate } = event.data;
    try {
      if (cmd === 'load_document') {
        loadDocument(tabId, path, activate);
      } else if (cmd === 'activate_document') {
        activateDocument(tabId);
      } else if (cmd === 'command') {
        dispatch(tabId, command);
      } else if (cmd === 'save') {
        const document = documents.get(tabId);
        if (!document) return;
        document.model.store();
        zetajs.mainPort.postMessage({ cmd: 'saved', tabId, path: document.path });
      } else if (cmd === 'close_document') {
        const document = documents.get(tabId);
        if (!document) return;
        document.model.close(true);
        FS.unlink(document.path);
        documents.delete(tabId);
        if (activeTabId === tabId) {
          activeTabId = null;
          const nextTabId = documents.keys().next().value;
          if (nextTabId) activateDocument(nextTabId);
        }
      }
    } catch (error) {
      zetajs.mainPort.postMessage({ cmd: 'office_error', tabId, error: String(error) });
    }
  };
  zetajs.mainPort.postMessage({ cmd: 'office_ready' });
});
