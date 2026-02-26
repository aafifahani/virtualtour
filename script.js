// script.js

document.addEventListener('DOMContentLoaded', () => {
    const storyPanel = document.getElementById('story-panel');
    const toggleStoryButton = document.getElementById('toggle-story');
    const narrateStoryButton = document.getElementById('narrate-story');
    const revealFactButton = document.getElementById('reveal-fact');
    const viewStreetViewButton = document.getElementById('view-street-view'); // New button
    const streetViewPanel = document.getElementById('street-view-panel'); // New panel
    const closeStreetViewButton = document.getElementById('close-street-view'); // New button
    const streetViewIframe = document.getElementById('street-view-iframe'); // New iframe
    const emergencyPanel = document.getElementById('emergency-panel');
    const closeEmergencyButton = document.getElementById('close-emergency');

    const emergencyMedicalButton = document.getElementById('emergency-medical');
    const emergencyFireButton = document.getElementById('emergency-fire');
    const emergencyPoliceButton = document.getElementById('emergency-police');
    const emergencyWomenButton = document.getElementById('emergency-women');
    const emergencyFloodButton = document.getElementById('emergency-flood');
    const voiceCommandToggle = document.getElementById('voice-command-toggle');

    let userLocation = null; // To store user's current location [latitude, longitude]
    let userMarker = null; // To store the user's map marker
    let userAccuracyCircle = null; // To store the accuracy circle for user location

    let touristSpots = []; // To store data from data.json
    let emergencyContacts = []; // To store emergency contacts from emergency_contacts.json
    let currentSpot = null; // To store the currently displayed spot for Street View and narration

    // --- Gemini API Integration ---
    const GEMINI_API_KEY = "AIzaSyABdqOalkvF5-p0oi7sY0yu5BwTTeDLYlA"; // User-provided API key - WARNING: Exposed in client-side code!
    const GEMINI_MODEL_NAME = "models/gemini-2.5-flash"; // Correct model name from ListModels API response

    const getGeminiSuggestionsButton = document.getElementById('get-gemini-suggestions');
    const geminiResponseDiv = document.getElementById('gemini-response');

    getGeminiSuggestionsButton.addEventListener('click', async () => {
        if (!currentSpot) {
            geminiResponseDiv.textContent = "Please select a tourist spot first.";
            return;
        }

        geminiResponseDiv.innerHTML = "Getting suggestions from Gemini AI... Please wait.";

        const prompt = `For the tourist spot "${currentSpot.name}" in ${currentSpot.location[0]},${currentSpot.location[1]}, provide a list of 2-3 nearby hotels, 2-3 nearby hospitals, and suggest the best time to visit and a crowd prediction (e.g., "High", "Medium", "Low"). Format the response clearly with headings.`;

        try {
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL_NAME}:generateContent?key=${GEMINI_API_KEY}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    contents: [{
                        parts: [{ text: prompt }]
                    }]
                })
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(`API Error: ${response.status} - ${errorData.error.message || response.statusText}`);
            }

            const data = await response.json();
            const geminiText = data.candidates[0].content.parts[0].text;
            geminiResponseDiv.innerHTML = `<strong>Gemini AI Suggestions for ${currentSpot.name}:</strong><br><pre>${geminiText}</pre>`;

        } catch (error) {
            console.error('Error calling Gemini API:', error);
            geminiResponseDiv.innerHTML = `Error getting suggestions: ${error.message}. Please check your API key and internet connection.`;
        }
    });

    // Function to load emergency contacts
    const loadEmergencyContacts = async () => {
        try {
            const response = await fetch('emergency_contacts.json');
            emergencyContacts = await response.json();
            console.log('Emergency Contacts Loaded:', emergencyContacts);
        } catch (error) {
            console.error('Error loading emergency contacts:', error);
        }
    };

    // --- Speech Recognition ---
    let recognition;
    let isListening = false;

    if ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window) {
        recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
        recognition.continuous = false; // Listen for a single utterance
        recognition.lang = 'en-US';
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => {
            console.log('Voice recognition started. Say an emergency command...');
            isListening = true;
            voiceCommandToggle.textContent = 'Stop Voice Command';
        };

        recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript.toLowerCase();
            console.log('Voice Command:', transcript);
            if (transcript.includes('medical')) {
                showEmergencyPanel('Medical');
            } else if (transcript.includes('fire')) {
                showEmergencyPanel('Fire');
            } else if (transcript.includes('police')) {
                showEmergencyPanel('Police');
            } else if (transcript.includes('women safety') || transcript.includes('woman safety')) {
                showEmergencyPanel('Women Safety');
            } else if (transcript.includes('flood')) {
                showEmergencyPanel('Flood');
            } else {
                alert('Command not recognized. Please try again (e.g., "Medical emergency", "Call police").');
            }
        };

        recognition.onend = () => {
            console.log('Voice recognition ended.');
            isListening = false;
            voiceCommandToggle.textContent = 'Start Voice Command';
        };

        recognition.onerror = (event) => {
            console.error('Speech recognition error:', event.error);
            isListening = false;
            voiceCommandToggle.textContent = 'Start Voice Command';
            alert('Speech recognition error: ' + event.error);
        };

        voiceCommandToggle.addEventListener('click', () => {
            if (isListening) {
                recognition.stop();
            } else {
                recognition.start();
            }
        });
    } else {
        voiceCommandToggle.style.display = 'none';
        console.warn('Speech Recognition API not supported in this browser.');
    }


    // Function to calculate distance between two points using Haversine formula
    const calculateDistance = (lat1, lon1, lat2, lon2) => {
        const R = 6371e3; // metres
        const phi1 = lat1 * Math.PI / 180; // phi, lambda in radians
        const phi2 = lat2 * Math.PI / 180;
        const deltaPhi = (lat2 - lat1) * Math.PI / 180;
        const deltaLambda = (lon2 - lon1) * Math.PI / 180;

        const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
                  Math.cos(phi1) * Math.cos(phi2) *
                  Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        const distance = R * c; // in metres
        return (distance / 1000).toFixed(2); // return in kilometers
    };

    // Function to update distance display for a given spot
    const updateDistanceDisplay = (spot) => {
        const distanceElement = document.getElementById('distance');
        if (userLocation && spot) {
            const dist = calculateDistance(userLocation[0], userLocation[1], spot.location[0], spot.location[1]);
            distanceElement.textContent = `You are ${dist} km away from ${spot.name}.`;
        } else {
            distanceElement.textContent = 'Distance: N/A (user location not available)';
        }
    };

    // Function to display spot details in the story panel
    const displaySpotDetails = (spot) => {
        currentSpot = spot; // Set the current spot
        document.getElementById('spot-name').textContent = spot.name;
        document.getElementById('spot-story').textContent = spot.story;
        document.getElementById('spot-fact').textContent = spot.hidden_fact;
        document.getElementById('spot-fact').classList.add('hidden'); // Hide fact by default
        storyPanel.classList.remove('hidden');
        updateDistanceDisplay(spot);

        // Populate Street View controls
        const streetViewControls = document.getElementById('street-view-controls');
        streetViewControls.innerHTML = ''; // Clear previous buttons

        if (currentSpot.streetViewUrls && Object.keys(currentSpot.streetViewUrls).length > 0) {
            viewStreetViewButton.style.display = 'block'; // Show the main "View Street View" button

            for (const viewName in currentSpot.streetViewUrls) {
                const viewUrl = currentSpot.streetViewUrls[viewName];
                const button = document.createElement('button');
                button.textContent = `View ${viewName.charAt(0).toUpperCase() + viewName.slice(1)}`;
                button.addEventListener('click', () => {
                    streetViewIframe.src = viewUrl;
                    streetViewPanel.classList.remove('hidden');
                    if (currentSpot.story) {
                        speakText(currentSpot.story);
                    }
                });
                streetViewControls.appendChild(button);
            }
        } else {
            viewStreetViewButton.style.display = 'none'; // Hide if no Street View URLs
        }

        // Show/hide View in VR button
        const viewInVRButton = document.getElementById('view-in-vr'); // Re-declare for scope
        if (currentSpot.vrImageUrl) {
            viewInVRButton.style.display = 'block';
        } else {
            viewInVRButton.style.display = 'none';
        }
    };

    // Function to get user's current location
    const getUserLocation = () => {
        if (navigator.geolocation) {
            navigator.geolocation.watchPosition(
                (position) => {
                    const { latitude, longitude, accuracy } = position.coords;
                    userLocation = [latitude, longitude];
                    console.log('User location:', userLocation, 'Accuracy:', accuracy, 'meters');

                    // Update or create user marker
                    if (userMarker) {
                        userMarker.setLatLng(userLocation);
                        userAccuracyCircle.setLatLng(userLocation);
                        userAccuracyCircle.setRadius(accuracy);
                    } else {
                        userMarker = L.marker(userLocation)
                            .addTo(map)
                            .bindPopup('You are here!')
                            .openPopup();
                        userAccuracyCircle = L.circle(userLocation, {
                            radius: accuracy,
                            color: 'blue',
                            fillColor: '#0000ff',
                            fillOpacity: 0.1
                        }).addTo(map);
                    }
                    map.setView(userLocation, 13); // Center map on user

                    // Re-calculate distances for currently displayed spot if any
                    if (currentSpot) {
                        updateDistanceDisplay(currentSpot);
                    }
                },
                (error) => {
                    console.error('Error getting user location:', error);
                    // alert('Could not retrieve your location. Please allow geolocation access.'); // Removed alert for low-network friendly
                },
                {
                    enableHighAccuracy: true,
                    maximumAge: 0,
                    timeout: 5000,
                }
            );
        } else {
            alert('Geolocation is not supported by your browser.');
        }
    };

    // Function to load spots data from JSON and add markers
    const loadSpots = async () => {
        try {
            const response = await fetch('data.json');
            touristSpots = await response.json();
            console.log('Tourist Spots Loaded:', touristSpots);

            const placesList = document.getElementById('places-list');
            placesList.innerHTML = ''; // Clear existing list

            touristSpots.forEach(spot => {
                const marker = L.marker(spot.location).addTo(map)
                    .bindPopup(spot.name);

                marker.on('click', () => {
                    displaySpotDetails(spot);
                });

                // Add to places list
                const listItem = document.createElement('li');
                listItem.textContent = spot.name;
                listItem.addEventListener('click', () => {
                    displaySpotDetails(spot);
                    map.setView(spot.location, 13); // Center map on clicked spot
                });
                placesList.appendChild(listItem);
            });

            // Display details of the first spot on load
            if (touristSpots.length > 0) {
                displaySpotDetails(touristSpots[0]);
                map.setView(touristSpots[0].location, 13); // Center map on first spot
            }
        } catch (error) {
            console.error('Error loading tourist spots:', error);
        }
    };

    // --- Story Panel Interactions ---
    toggleStoryButton.addEventListener('click', () => {
        storyPanel.classList.toggle('hidden');
    });

    narrateStoryButton.addEventListener('click', () => {
        const storyText = document.getElementById('spot-story').textContent;
        if (storyText) {
            speakText(storyText);
        } else {
            console.log('No story to narrate.');
        }
    });

    // Function to speak text using Web Speech API
    const speakText = (text) => {
        if ('speechSynthesis' in window) {
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = 'en-US'; // Set language

            // Stop any ongoing speech before starting a new one
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(utterance);
        } else {
            console.error('Speech Synthesis API not supported in this browser.');
            alert('Your browser does not support speech synthesis.');
        }
    };

    revealFactButton.addEventListener('click', () => {
        const spotFact = document.getElementById('spot-fact');
        spotFact.classList.toggle('hidden');
        if (!spotFact.classList.contains('hidden')) {
            console.log('Hidden Fact Revealed');
        } else {
            console.log('Hidden Fact Hidden');
        }
    });

    // --- Street View Interactions ---
    viewStreetViewButton.addEventListener('click', () => {
        if (currentSpot && currentSpot.streetViewUrls && Object.keys(currentSpot.streetViewUrls).length > 0) {
            // Load the first available Street View URL by default
            const firstViewName = Object.keys(currentSpot.streetViewUrls)[0];
            const firstViewUrl = currentSpot.streetViewUrls[firstViewName];
            streetViewIframe.src = firstViewUrl;
            streetViewPanel.classList.remove('hidden');
            
            // Automatically narrate story when entering Street View
            if (currentSpot.story) {
                speakText(currentSpot.story);
            }
        } else {
            alert('No Street View URLs configured for this spot.');
        }
    });

    // --- VR View Interactions ---
    const viewInVRButton = document.getElementById('view-in-vr');
    viewInVRButton.addEventListener('click', () => {
        if (currentSpot && currentSpot.vrImageUrl) {
            const vrWindow = window.open(`vr_view.html?image=${encodeURIComponent(currentSpot.vrImageUrl)}&name=${encodeURIComponent(currentSpot.name)}`, '_blank');
            if (vrWindow) {
                vrWindow.focus();
            } else {
                alert('Pop-ups blocked! Please allow pop-ups for this site to view VR.');
            }
        } else {
            alert('VR image not available for this spot. Please add it to data.json.');
        }
    });


    closeStreetViewButton.addEventListener('click', () => {
        streetViewPanel.classList.add('hidden');
        streetViewIframe.src = ''; // Clear iframe src to stop any media
        window.speechSynthesis.cancel(); // Stop narration
    });


    // --- Emergency Panel Interactions ---
    const showEmergencyPanel = (type) => {
        console.log(`Emergency type: ${type}`);
        const contactDetails = document.getElementById('emergency-contact-details');
        contactDetails.innerHTML = ''; // Clear previous contacts

        const relevantContacts = emergencyContacts.filter(contact => contact.type === type);

        if (relevantContacts.length > 0 && userLocation) {
            // Calculate distance to each contact and sort by distance
            relevantContacts.forEach(contact => {
                contact.distance = calculateDistance(
                    userLocation[0], userLocation[1],
                    contact.location[0], contact.location[1]
                );
            });
            relevantContacts.sort((a, b) => a.distance - b.distance);

            relevantContacts.forEach(contact => {
                const contactDiv = document.createElement('div');
                contactDiv.innerHTML = `
                    <p><strong>${contact.name}</strong> (${contact.distance} km away)</p>
                    <p>${contact.description}</p>
                    <a href="tel:${contact.phone}">${contact.phone}</a>
                    <hr>
                `;
                contactDetails.appendChild(contactDiv);
            });
        } else if (relevantContacts.length > 0 && !userLocation) {
             contactDetails.innerHTML = `<p><strong>${type} Contacts (Location Unknown)</strong></p>`;
             relevantContacts.forEach(contact => {
                const contactDiv = document.createElement('div');
                contactDiv.innerHTML = `
                    <p><strong>${contact.name}</strong></p>
                    <p>${contact.description}</p>
                    <a href="tel:${contact.phone}">${contact.phone}</a>
                    <hr>
                `;
                contactDetails.appendChild(contactDiv);
            });
            contactDetails.innerHTML += `<p style="color: red; font-weight: bold;">Allow location access for distance calculation and sorting.</p>`;
        }
        else {
            contactDetails.innerHTML = `<p>No emergency contacts found for ${type}.</p>`;
        }
        emergencyPanel.classList.remove('hidden');
    };

    emergencyMedicalButton.addEventListener('click', () => showEmergencyPanel('Medical'));
    emergencyFireButton.addEventListener('click', () => showEmergencyPanel('Fire'));
    emergencyPoliceButton.addEventListener('click', () => showEmergencyPanel('Police'));
    emergencyWomenButton.addEventListener('click', () => showEmergencyPanel('Women Safety'));
    emergencyFloodButton.addEventListener('click', () => showEmergencyPanel('Flood'));

    closeEmergencyButton.addEventListener('click', () => {
        emergencyPanel.classList.add('hidden');
    });

    // --- Map Initialization ---
    const map = L.map('map').setView([27.1751, 78.0421], 13); // Default to Taj Mahal for now

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);

    getUserLocation(); // Request user location on page load
    loadSpots(); // Load tourist spots and add markers
    loadEmergencyContacts(); // Load emergency contacts

    console.log('DOM Content Loaded. Map initialized.');
});