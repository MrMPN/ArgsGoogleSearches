document.addEventListener('DOMContentLoaded', function () {
  const argumentsList = document.getElementById('argumentsList');
  const newArgumentInput = document.getElementById('newArgument');
  const addButton = document.getElementById('addButton');
  const udmToggle = document.getElementById('udmToggle');
  const chipsContainer = document.getElementById('chipsContainer');

  // Load and display arguments
  function loadArguments() {
    chrome.storage.local.get('arguments').then((result) => {
      const args = result.arguments || [];
      displayArguments(args);
    });
  }

  // Load UDM toggle state
  function loadUdmState() {
    chrome.storage.local.get('udmEnabled').then((result) => {
      // Invert logic for display: If udmEnabled is TRUE, it means &udm=14 is ON, so AI is OFF.
      // BUT the toggle says "AI Overviews". So if udmEnabled is TRUE (AI OFF), toggle should be FALSE (unchecked).
      // wait, let's keep it simple. existing logic:
      // udmEnabled = true -> &udm=14 appended -> Standard Web Search (AI OFF)
      // The UI says "AI Overviews".
      // Checked = AI ON (udmEnabled = false)
      // Unchecked = AI OFF (udmEnabled = true)

      // Let's actually reverse the storage logic to match the UI if needed, but for now let's just map it.
      // IF udmEnabled in storage is TRUE (param is added), AI is HIDDEN.
      // So Toggle Checked (AI Shown) should mean udmEnabled = FALSE.

      const isUdmParamActive = result.udmEnabled || false;
      udmToggle.checked = !isUdmParamActive;
    });
  }

  // Toggle UDM parameter
  function toggleUdm(showAi) {
    // If "Show AI" is true, we DISABLE the udm param (udmEnabled = false)
    const enableUdmParam = !showAi;
    chrome.storage.local.set({ udmEnabled: enableUdmParam });
  }

  // Sync chip states with active arguments
  function updateChipStates(args) {
    const activeTexts = new Set(args.map(a => a.text));
    const chips = chipsContainer.querySelectorAll('.chip');

    chips.forEach(chip => {
      const arg = chip.dataset.arg;
      if (activeTexts.has(arg)) {
        chip.classList.add('active');
      } else {
        chip.classList.remove('active');
      }
    });
  }

  // Display arguments in the list
  function displayArguments(args) {
    updateChipStates(args);
    // Clear existing content
    while (argumentsList.firstChild) {
      argumentsList.removeChild(argumentsList.firstChild);
    }

    if (args.length === 0) {
      const emptyState = document.createElement('div');
      emptyState.className = 'empty-state';
      emptyState.textContent = 'No arguments active';
      argumentsList.appendChild(emptyState);
    } else {
      args.forEach((arg, index) => {
        const argumentItem = document.createElement('div');
        argumentItem.className = 'argument-item';

        const argumentText = document.createElement('span');
        argumentText.className = 'argument-text';
        argumentText.textContent = arg.text;

        const controls = document.createElement('div');
        controls.className = 'argument-controls';

        // Toggle Switch
        const switchLabel = document.createElement('label');
        switchLabel.className = 'switch';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = arg.enabled;
        checkbox.addEventListener('change', () => toggleArgument(index, checkbox.checked));

        const slider = document.createElement('span');
        slider.className = 'slider';
        switchLabel.appendChild(checkbox);
        switchLabel.appendChild(slider);

        const deleteButton = document.createElement('button');
        deleteButton.className = 'delete-button';
        deleteButton.title = 'Remove argument';
        // HTML entity for multiplication sign (X)
        deleteButton.innerHTML = '&times;';
        deleteButton.addEventListener('click', () => deleteArgument(index));

        const pinButton = document.createElement('button');
        pinButton.className = 'pin-button';
        pinButton.title = 'Save to Quick Add';
        // Star character
        pinButton.innerHTML = '&#9733;';
        pinButton.addEventListener('click', () => saveToQuickAdd(arg.text));

        controls.appendChild(switchLabel);
        controls.appendChild(pinButton);
        controls.appendChild(deleteButton);

        argumentItem.appendChild(argumentText);
        argumentItem.appendChild(controls);
        argumentsList.appendChild(argumentItem);
      });
    }
  }

  // Save active argument to Quick Add chips
  function saveToQuickAdd(argText) {
    chrome.storage.local.get('quickAddChips').then((result) => {
      let chips = result.quickAddChips || [];

      // Check if already exists
      if (chips.some(c => c.arg === argText)) {
        alert('This argument is already in Quick Add.');
        return;
      }

      const label = prompt('Enter a label for this shortcut:', argText);
      if (label === null || label.trim() === '') return; // User cancelled or empty

      chips.push({ label: label.trim(), arg: argText });
      chrome.storage.local.set({ quickAddChips: chips }, () => {
        loadChips();
      });
    });
  }

  // Toggle an argument's enabled state
  function toggleArgument(index, enabled) {
    chrome.storage.local.get('arguments').then((result) => {
      const args = result.arguments || [];
      if (args[index]) {
        args[index].enabled = enabled;
        chrome.storage.local.set({ arguments: args });
      }
    });
  }

  // Delete an argument
  function deleteArgument(index) {
    chrome.storage.local.get('arguments').then((result) => {
      const args = result.arguments || [];
      args.splice(index, 1);
      chrome.storage.local.set({ arguments: args }, () => {
        displayArguments(args);
      });
    });
  }

  // Delete argument by text (for chip toggling)
  function deleteArgumentByText(text) {
    chrome.storage.local.get('arguments').then((result) => {
      const args = result.arguments || [];
      const newArgs = args.filter(a => a.text !== text);
      if (newArgs.length !== args.length) {
        chrome.storage.local.set({ arguments: newArgs }, () => {
          displayArguments(newArgs);
        });
      }
    });
  }

  // Add a new argument (from input or chip)
  function addArgument(text) {
    text = text.trim();
    if (!text) return;

    chrome.storage.local.get('arguments').then((result) => {
      const args = result.arguments || [];
      // Check if argument already exists
      if (args.some(arg => arg.text === text)) {
        // Visual feedback? For now just return to avoid dupe
        const existing = document.querySelectorAll('.argument-text');
        existing.forEach(el => {
          if (el.textContent === text) {
            el.parentElement.style.borderColor = 'var(--text-main)';
            setTimeout(() => el.parentElement.style.borderColor = '', 300);
          }
        });
        return;
      }

      args.push({ text, enabled: true });
      chrome.storage.local.set({ arguments: args }, () => {
        newArgumentInput.value = '';
        displayArguments(args);
      });
    });
  }

  // Event listeners
  addButton.addEventListener('click', () => addArgument(newArgumentInput.value));

  newArgumentInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') addArgument(newArgumentInput.value);
  });

  udmToggle.addEventListener('change', (e) => {
    toggleUdm(e.target.checked);
  });

  // Chip listeners
  chipsContainer.addEventListener('click', (e) => {
    // Handle Remove Click
    if (e.target.classList.contains('chip-remove') || e.target.closest('.chip-remove')) {
      e.stopPropagation(); // Prevent toggling the argument
      const chip = e.target.closest('.chip');
      const arg = chip.dataset.arg;
      const label = chip.dataset.label;
      removeChip(arg, label);
      return;
    }

    // Handle Chip Toggle Click
    const chip = e.target.closest('.chip');
    if (chip) {
      const arg = chip.dataset.arg;
      if (arg) {
        // Check if it's a "template" that needs user input
        if (arg.trim() === '" "') {
          newArgumentInput.value = '""';
          newArgumentInput.focus();
          // Move cursor between quotes
          newArgumentInput.setSelectionRange(1, 1);
        } else if (arg.endsWith(':')) {
          // Like site:
          newArgumentInput.value = arg;
          newArgumentInput.focus();
        } else {
          // Toggle logic
          if (chip.classList.contains('active')) {
            deleteArgumentByText(arg);
          } else {
            addArgument(arg);
          }
        }
      }
    }
  });

  // Default Chips
  const DEFAULT_CHIPS = [
    { label: 'Pre-AI', arg: 'before:2023' },
    { label: 'Catalan', arg: '&lr=lang_ca' },
    { label: 'PDFs', arg: 'filetype:pdf' },
    { label: 'Reddit', arg: 'site:reddit.com' },
    { label: 'No Pinterest', arg: '-site:pinterest.*' },
    { label: 'Past Year', arg: 'after:2023' },
    { label: 'Exact Match', arg: ' " " ' },
    { label: 'GitHub', arg: 'site:github.com' }
  ];

  // Load and render chips
  function loadChips() {
    chrome.storage.local.get('quickAddChips').then((result) => {
      let chips = result.quickAddChips;

      // Initialize defaults if empty or undefined
      if (!chips || chips.length === 0) {
        chips = DEFAULT_CHIPS;
        chrome.storage.local.set({ quickAddChips: chips });
      }

      renderChips(chips);
    });
  }

  function renderChips(chips) {
    // Save current active state to restore active class
    // actually displayArguments does this, so we just need to re-run updateChipStates after render?
    // or just let displayArguments run? loadChips is async, loadArguments is async. 
    // We should call sync after render.

    // Clear chips
    while (chipsContainer.firstChild) {
      chipsContainer.removeChild(chipsContainer.firstChild);
    }

    chips.forEach(chipData => {
      const chip = document.createElement('div');
      chip.className = 'chip';
      chip.dataset.arg = chipData.arg;
      chip.dataset.label = chipData.label;
      chip.textContent = chipData.label;

      const removeBtn = document.createElement('span');
      removeBtn.className = 'chip-remove';
      removeBtn.innerHTML = '&times;';
      removeBtn.title = 'Remove from Quick Add';

      chip.appendChild(removeBtn);
      chipsContainer.appendChild(chip);
    });

    // Refresh active states
    chrome.storage.local.get('arguments').then((result) => {
      updateChipStates(result.arguments || []);
    });
  }

  function removeChip(arg, label) {
    chrome.storage.local.get('quickAddChips').then((result) => {
      let chips = result.quickAddChips || [];
      const newChips = chips.filter(c => c.arg !== arg);

      chrome.storage.local.set({ quickAddChips: newChips }, () => {
        loadChips();
      });
    });
  }

  // Initial load
  loadArguments();
  loadUdmState();
  loadChips();
});
