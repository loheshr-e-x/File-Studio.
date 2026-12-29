import { useEffect } from 'preact/hooks';
import { isLoading, setTabActions, setTabNav } from '../store';
import { isOfficeRuntimeReady, sendOfficeMessage, startOfficeRuntime, subscribeOfficeMessages } from '../utils/officeRuntime';

export function OfficeEngine({ tab, isActive }) {
  useEffect(() => {
    const ext = tab.name.split('.').pop().toLowerCase();
    const isPresentation = ['pptx', 'odp', 'ppt'].includes(ext);
    const isSpreadsheet = ['xlsx', 'ods', 'csv'].includes(ext);
    const prevCmd = isPresentation ? '.uno:PreviousPage' : isSpreadsheet ? '.uno:JumpToPrevTable' : '.uno:PageUp';
    const nextCmd = isPresentation ? '.uno:NextPage' : isSpreadsheet ? '.uno:JumpToNextTable' : '.uno:PageDown';

    setTabActions(tab.id, [
      { label: 'Save to Disk', onClick: () => sendOfficeMessage({ cmd: 'save', tabId: tab.id }) },
      { label: 'Bold', onClick: () => sendOfficeMessage({ cmd: 'command', tabId: tab.id, command: '.uno:Bold' }) },
      ...(isPresentation ? [
        { label: '+ Add Slide', onClick: () => sendOfficeMessage({ cmd: 'command', tabId: tab.id, command: '.uno:InsertPage' }) },
        { label: 'Delete Slide', onClick: () => sendOfficeMessage({ cmd: 'command', tabId: tab.id, command: '.uno:DeletePage' }) }
      ] : []),
      ...(isSpreadsheet ? [
        { label: '+ Add Sheet', onClick: () => sendOfficeMessage({ cmd: 'command', tabId: tab.id, command: '.uno:Insert' }) },
        { label: 'Sum (Σ)', onClick: () => sendOfficeMessage({ cmd: 'command', tabId: tab.id, command: '.uno:AutoSum' }) }
      ] : [])
    ]);
    setTabNav(tab.id, {
      prevLabel: isPresentation ? '◀ Prev Slide' : isSpreadsheet ? '◀ Prev Sheet' : '◀ Page Up',
      nextLabel: isPresentation ? 'Next Slide ▶' : isSpreadsheet ? 'Next Sheet ▶' : 'Page Down ▶',
      onPrev: () => sendOfficeMessage({ cmd: 'command', tabId: tab.id, command: prevCmd }),
      onNext: () => sendOfficeMessage({ cmd: 'command', tabId: tab.id, command: nextCmd })
    });

    let disposed = false;

    async function startEngine() {
      isLoading.value = true;
      try {
        const helper = await startOfficeRuntime();
        const selectedFile = await tab.adapter.getFile();
        const buffer = await selectedFile.arrayBuffer();
        if (disposed) return;

        const path = `/tmp/${tab.id}.${ext}`;
        helper.FS.writeFile(path, new Uint8Array(buffer));

        const onMessage = async (message) => {
          if (message.tabId !== tab.id) return;
          if (message.cmd === 'document_ready') {
            isLoading.value = false;
            const canvas = document.getElementById('qtcanvas');
            canvas?.focus();
            window.dispatchEvent(new Event('resize'));
          }
          if (message.cmd === 'office_error') {
            console.error('Office engine error:', message.error);
            isLoading.value = false;
          }
          if (message.cmd === 'saved') {
            try {
              const savedBytes = helper.FS.readFile(message.path);
              await tab.adapter.save(savedBytes);
              alert('Saved directly to disk!');
            } catch (error) {
              console.error('Office save failed:', error);
              alert('Saving the document failed. Check the console for details.');
            }
          }
        };
        unsubscribeMessages = subscribeOfficeMessages(onMessage);
        sendOfficeMessage({ cmd: 'load_document', tabId: tab.id, path, activate: isActive });
      } catch (error) {
        console.error('Office engine failed to start:', error);
        isLoading.value = false;
      }
    }

    let unsubscribeMessages = () => {};
    startEngine();

    return () => {
      disposed = true;
      unsubscribeMessages();
      sendOfficeMessage({ cmd: 'close_document', tabId: tab.id });
      setTabActions(tab.id, []);
      setTabNav(tab.id, null);
    };
  }, [tab.id, tab.adapter, tab.name]);

  useEffect(() => {
    if (isActive) {
      sendOfficeMessage({ cmd: 'activate_document', tabId: tab.id });
      if (isOfficeRuntimeReady()) {
        const canvas = document.getElementById('qtcanvas');
        canvas?.focus();
        window.dispatchEvent(new Event('resize'));
      }
    }
  }, [isActive, tab.id]);

  return null;
}
