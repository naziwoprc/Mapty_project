'use strict';

const form = document.querySelector('.form');
const containerWorkouts = document.querySelector('.workouts');
const inputType = document.querySelector('.form__input--type');
const inputDistance = document.querySelector('.form__input--distance');
const inputDuration = document.querySelector('.form__input--duration');
const inputCadence = document.querySelector('.form__input--cadence');
const inputElevation = document.querySelector('.form__input--elevation');
const deleteAllBtn = document.querySelector('.btn__delete-all');
const sortSelect = document.querySelector('.sort-workouts');
const sortBtn = document.querySelector('.btn__sort');
const modal = document.querySelector('.modal');
const overlay = document.querySelector('.overlay');
const btnModalConfirm = document.querySelector('.btn__modal--confirm');
const btnModalCancel = document.querySelector('.btn__modal--cancel');
const toast = document.querySelector('.toast');
const toastMessage = document.querySelector('.toast__message');
const showAllBtn = document.querySelector('.btn__show-all');

class Workout {
  date = new Date();
  id = (Date.now() + '').slice(-10);
  clicks = 0;
  constructor(coords, distance, duration) {
    // this.date = ...;
    // this.id = ...;
    this.coords = coords;
    this.distance = distance; // in km
    this.duration = duration; // in min
  }

  _setDescription() {
    // prettier-ignore
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

    this.description = `${this.type[0].toUpperCase()}${this.type.slice(1)} on ${
      months[this.date.getMonth()]
    } ${this.date.getDate()}`;
  }

  click() {
    this.clicks++;
  }
}
class Running extends Workout {
  type = 'running';
  constructor(coords, distance, duration, cadence) {
    super(coords, distance, duration);
    this.cadence = cadence;
    this.calcPace();
    this._setDescription();
  }

  calcPace() {
    // min/km
    this.pace = this.duration / this.distance;
    return this.pace;
  }
}
class Cycling extends Workout {
  type = 'cycling';
  constructor(coords, distance, duration, elevationGain) {
    super(coords, distance, duration);
    this.elevationGain = elevationGain;
    // this.type = 'cycling';
    this.calcSpeed();
    this._setDescription();
  }

  calcSpeed() {
    // km/h
    this.speed = this.distance / (this.duration / 60);
    return this.speed;
  }
}

// const run1 = new Running([39, -12], 5.2, 24, 178);
// const cycling1 = new Cycling([39, -12], 27, 95, 523);
// console.log(run1, cycling1);

////////////////////////////////////////////////////
// APPLICATION ARCHITECTURE
class App {
  #map;
  #mapEvent;
  #mapZoomLevel = 13;
  #workouts = [];
  #workoutToEdit;
  #boundClickHandler;
  #polyline;
  #circles = [];
  constructor() {
    // Get user's position
    this._getPosition();

    // Get data from local storage
    this._getLocalStorage();

    // Attach event handlers
    form.addEventListener('submit', this._newWorkout.bind(this));

    inputType.addEventListener('change', this._toggleElevationField.bind(this));
    containerWorkouts.addEventListener('click', this._moveToPopup.bind(this));

    deleteAllBtn.addEventListener('click', this._deleteAllWorkouts.bind(this));
    sortBtn.addEventListener('click', this._sortWorkouts.bind(this));
    btnModalConfirm.addEventListener(
      'click',
      this._confirmDeleteAll.bind(this)
    );
    btnModalCancel.addEventListener('click', this._hideModal.bind(this));
    overlay.addEventListener('click', this._hideModal.bind(this));

    showAllBtn.addEventListener('click', this._showAllWorkouts.bind(this));
  }

  _getPosition() {
    if (navigator.geolocation)
      navigator.geolocation.getCurrentPosition(
        this._loadMap.bind(this),
        function () {
          alert('Could not get your position');
        }
      );
  }

  _loadMap(position) {
    const { latitude } = position.coords;
    const { longitude } = position.coords;

    const coords = [latitude, longitude];

    this.#map = L.map('map').setView(coords, this.#mapZoomLevel);
    // console.log(map);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(this.#map);

    // Handling clicks on map
    this.#map.on('click', this._showForm.bind(this));

    this.#workouts.forEach(work => {
      this._renderWorkoutMarker(work);
    });
  }

  _showForm(mapE) {
    this.#mapEvent = mapE;
    form.classList.remove('hidden');

    // Clear any previous errors when opening form
    this._clearAllErrors();
    inputDistance.focus();
  }

  _hideForm() {
    // Empty inputs
    inputDistance.value =
      inputDuration.value =
      inputCadence.value =
      inputElevation.value =
        '';

    form.style.display = 'none';
    form.classList.add('hidden');
    setTimeout(() => (form.style.display = 'grid'), 1000);
  }

  _toggleElevationField() {
    inputElevation.closest('.form__row').classList.toggle('form__row--hidden');
    inputCadence.closest('.form__row').classList.toggle('form__row--hidden');
  }

  _newWorkout(e) {
    const validInputs = (...inputs) =>
      inputs.every(inp => Number.isFinite(inp));
    const allPositive = (...inputs) => inputs.every(inp => inp > 0);

    e.preventDefault();
    this._clearAllErrors();

    // Get data from the form
    const type = inputType.value;
    const distance = +inputDistance.value;
    const duration = +inputDuration.value;
    let lat, lng;

    if (this.#workoutToEdit) {
      // Editing - use existing coordinates
      lat = this.#workoutToEdit.coords[0];
      lng = this.#workoutToEdit.coords[1];
    } else {
      // New workout - use map click coordinates
      const coords = this.#mapEvent.latlng;
      lat = coords.lat;
      lng = coords.lng;
    }

    let workout;

    // if workout running, creats running object
    if (type === 'running') {
      const cadence = +inputCadence.value;

      // check if data is valid
      if (!validInputs(distance, duration, cadence)) {
        if (!Number.isFinite(distance)) this._showInlineError(inputDistance);
        if (!Number.isFinite(duration)) this._showInlineError(inputDuration);
        if (!Number.isFinite(cadence)) this._showInlineError(inputCadence);
        return;
      }

      if (!allPositive(distance, duration, cadence)) {
        if (distance <= 0) this._showInlineError(inputDistance);
        if (duration <= 0) this._showInlineError(inputDuration);
        if (cadence <= 0) this._showInlineError(inputCadence);
        return;
      }

      workout = new Running([lat, lng], distance, duration, cadence);
    }

    // if workout cycling, creats cycling object
    if (type === 'cycling') {
      // check if data is valid
      const elevation = +inputElevation.value;
      if (!validInputs(distance, duration, elevation)) {
        if (!Number.isFinite(distance)) this._showInlineError(inputDistance);
        if (!Number.isFinite(duration)) this._showInlineError(inputDuration);
        if (!Number.isFinite(elevation)) this._showInlineError(inputElevation);
        return;
      }
      if (!allPositive(distance, duration)) {
        if (distance <= 0) this._showInlineError(inputDistance);
        if (duration <= 0) this._showInlineError(inputDuration);
        return;
      }
      workout = new Cycling([lat, lng], distance, duration, elevation);
    }

    if (this.#workoutToEdit) {
      // Find the workout in the array and replace it
      const index = this.#workouts.findIndex(
        work => work.id === this.#workoutToEdit.id
      );
      this.#workouts[index] = workout;

      // Remove old workout from the DOM
      const oldWorkoutEl = document.querySelector(
        `[data-id="${this.#workoutToEdit.id}"]`
      );
      if (oldWorkoutEl) oldWorkoutEl.remove();

      // Render the updated workout
      this._renderWorkout(workout);

      this.#workoutToEdit = null;

      // Set local storage to all workouts
      this._setLocalStorage();

      this._showToast('Workout added successfully!', 'success');

      // Hide form + clear input fields
      this._hideForm();

      return;
    } else {
      // Add new new object to workout array
      this.#workouts.push(workout);

      // Render workout on map as marker

      this._renderWorkoutMarker(workout);

      // Render workout on list
      this._renderWorkout(workout);
    }

    // Hide form + clear input fields
    this._hideForm();

    // Set local storage to all workouts
    this._setLocalStorage();
  }

  // Display marker

  _renderWorkoutMarker(workout) {
    const marker = L.marker(workout.coords) // Add "const marker =" here!
      .addTo(this.#map)
      .bindPopup(
        L.popup({
          maxWidth: 250,
          minWidth: 100,
          autoClose: false,
          closeOnClick: false,
          className: `${workout.type}-popup`,
        })
      )
      .setPopupContent(
        `${workout.type === 'running' ? '🏃‍♂️' : '🚴‍♀️'} ${workout.description}`
      )
      .openPopup();

    workout.marker = marker;
  }

  _renderWorkout(workout) {
    let html = `
    <li class="workout workout--${workout.type}" data-id="${workout.id}">
          <h2 class="workout__title">${workout.description}</h2>
          <span class="workout__delete" data-id="${workout.id}">❌</span>
          <span class="workout__edit" data-id="${workout.id}">📝</span>
          <div class="workout__details">
            <span class="workout__icon">${
              workout.type === 'running' ? '🏃‍♂️' : '🚴‍♀'
            }</span>
            <span class="workout__value">${workout.distance}</span>
            <span class="workout__unit">km</span>
          </div>
          <div class="workout__details">
            <span class="workout__icon">⏱</span>
            <span class="workout__value">${workout.duration}</span>
            <span class="workout__unit">min</span>
          </div>`;

    if (workout.type === 'running') {
      html += `<div class="workout__details">
            <span class="workout__icon">⚡️</span>
            <span class="workout__value">${workout.pace.toFixed(1)}</span>
            <span class="workout__unit">min/km</span>
          </div>
          <div class="workout__details">
            <span class="workout__icon">🦶🏼</span>
            <span class="workout__value">${workout.cadence}</span>
            <span class="workout__unit">spm</span>
          </div>
        </li>`;
    }

    if (workout.type === 'cycling') {
      html += `<div class="workout__details">
            <span class="workout__icon">⚡️</span>
            <span class="workout__value">${workout.speed.toFixed(1)}</span>
            <span class="workout__unit">km/h</span>
          </div>
          <div class="workout__details">
            <span class="workout__icon">⛰</span>
            <span class="workout__value">${workout.elevationGain}</span>
            <span class="workout__unit">m</span>
          </div>
        </li>`;
    }
    form.insertAdjacentHTML('afterend', html);
  }

  _moveToPopup(e) {
    const workoutEdit = e.target.closest('.workout__edit');
    const workoutDelete = e.target.closest('.workout__delete');

    // Check delete first
    if (workoutDelete) {
      this._deleteWorkout(workoutDelete);
      return;
    }

    // Check edit second
    if (workoutEdit) {
      this._editWorkout(workoutEdit);
      return;
    }

    // Then check for regular workout click
    const workoutEl = e.target.closest('.workout');
    if (!workoutEl) return;

    const workout = this.#workouts.find(
      work => work.id === workoutEl.dataset.id
    );

    this.#map.setView(workout.coords, this.#mapZoomLevel, {
      animate: true,
      pan: {
        duration: 1,
      },
    });

    // using the public interface
    // workout.click();
  }

  _setLocalStorage() {
    const workoutsForStorage = this.#workouts.map(workout => {
      const { marker, ...workoutData } = workout;
      return workoutData;
    });
    localStorage.setItem('workouts', JSON.stringify(workoutsForStorage));
  }

  _getLocalStorage() {
    const data = JSON.parse(localStorage.getItem('workouts'));

    if (!data) return;

    this.#workouts = data.map(work => {
      let workout;

      if (work.type === 'running') {
        workout = new Running(
          work.coords,
          work.distance,
          work.duration,
          work.cadence
        );
      }
      if (work.type === 'cycling') {
        workout = new Cycling(
          work.coords,
          work.distance,
          work.duration,
          work.elevationGain
        );
      }

      // Restore original date and id
      workout.date = new Date(work.date);
      workout.id = work.id;

      return workout;
    });

    this.#workouts.forEach(work => {
      this._renderWorkout(work);
    });
  }

  reset() {
    localStorage.removeItem('workouts');
    location.reload();
  }

  _editWorkout(workoutEdit) {
    const workout = this.#workouts.find(
      work => work.id === workoutEdit.dataset.id
    );

    // SHOW the form, don't hide it
    form.classList.remove('hidden');
    this._clearAllErrors();
    inputDistance.focus();

    // Store that you're editing
    this.#workoutToEdit = workout;

    // Set form values
    inputType.value = workout.type;
    inputDistance.value = workout.distance;
    inputDuration.value = workout.duration;

    if (workout.type === 'running') {
      inputCadence.value = workout.cadence;
    }
    if (workout.type === 'cycling') {
      inputElevation.value = workout.elevationGain;
    }

    this.#boundClickHandler = this._handleClickOutside.bind(this);
    document.addEventListener('click', this.#boundClickHandler);
  }

  _handleClickOutside(e) {
    if (!form.contains(e.target) && !e.target.closest('.workout__edit')) {
      this._hideForm();
      this.#workoutToEdit = null;
      document.removeEventListener('click', this.#boundClickHandler);
    }
  }

  _deleteWorkout(workoutDelete) {
    // FIRST: Find the workout before removing it
    const workout = this.#workouts.find(
      work => work.id === workoutDelete.dataset.id
    );

    // Remove marker from map
    if (workout && workout.marker) {
      this.#map.removeLayer(workout.marker);
    }

    // Remove from DOM
    const workoutEl = document.querySelector(
      `[data-id="${workoutDelete.dataset.id}"]`
    );
    if (workoutEl) workoutEl.remove();

    // Remove from array
    this.#workouts = this.#workouts.filter(
      work => work.id !== workoutDelete.dataset.id
    );

    // Clear polyline so it redraws without deleted workout
    if (this.#polyline) {
      this.#map.removeLayer(this.#polyline);
      this.#polyline = null;
    }
    this.#circles.forEach(circle => {
      this.#map.removeLayer(circle);
    });
    this.#circles = [];

    // Update storage
    this._setLocalStorage();
  }

  _sortWorkouts() {
    // 1. Get the selected sort option value
    const sortBy = sortSelect.value;

    // 2. If nothing selected, return
    if (!sortBy) return;

    // 3. Sort the workouts array based on the field
    this.#workouts.sort((a, b) => {
      if (a[sortBy] > b[sortBy]) return 1;
      if (a[sortBy] < b[sortBy]) return -1;
      return 0;
    });

    // 4. Re-render all workouts in the new order
    document.querySelectorAll('.workout').forEach(workEl => workEl.remove());

    this.#workouts.forEach(work => {
      this._renderWorkout(work);
    });

    // 5. Update the storage
    this._setLocalStorage();
  }
  _showModal() {
    modal.classList.remove('hidden');
    overlay.classList.remove('hidden');
  }

  _hideModal() {
    modal.classList.add('hidden');
    overlay.classList.add('hidden');
  }
  _deleteAllWorkouts() {
    // Show the modal instead of confirm
    this._showModal();

    // The actual deletion will happen when user clicks confirm button
  }
  _confirmDeleteAll() {
    // Hide modal first
    this._hideModal();

    // Clear polyline first
    if (this.#polyline) {
      this.#map.removeLayer(this.#polyline);
      this.#polyline = null;
    }
    this.#circles.forEach(circle => {
      this.#map.removeLayer(circle);
    });
    this.#circles = [];

    // Do the actual deletion (your existing deletion code)
    // Loop through and remove markers, clear array, etc.

    this.#workouts.forEach(work => {
      if (work.marker) {
        this.#map.removeLayer(work.marker);
      }
    });

    this.#workouts = [];

    document.querySelectorAll('.workout').forEach(workEl => workEl.remove());

    localStorage.removeItem('workouts');
  }

  _showToast(message, type = 'success') {
    toastMessage.textContent = message;
    toast.classList.remove('hidden', 'toast--error', 'toast--success');
    toast.classList.add(`toast--${type}`);

    // Auto-hide after 3 seconds
    setTimeout(() => {
      toast.classList.add('hidden');
    }, 3000);
  }

  _showInlineError(inputElement, show = true) {
    const errorIcon =
      inputElement.parentElement.querySelector('.form__error-icon');
    if (show) {
      errorIcon.classList.add('show');
      inputElement.style.borderColor = '#e74c3c';
    } else {
      errorIcon.classList.remove('show');
      inputElement.style.borderColor = '';
    }
  }

  _clearAllErrors() {
    document
      .querySelectorAll('.form__error-icon')
      .forEach(el => el.classList.remove('show'));
    document
      .querySelectorAll('.form__input')
      .forEach(input => (input.style.borderColor = ''));
  }

  _showAllWorkouts() {
    if (this.#workouts.length === 0) return;

    // Remove old polyline
    if (this.#polyline) {
      this.#map.removeLayer(this.#polyline);
      this.#polyline = null;
    }

    // Remove old circles
    this.#circles.forEach(circle => {
      this.#map.removeLayer(circle);
    });
    this.#circles = []; // Clear the array

    const bounds = L.latLngBounds();
    const coords = [];

    this.#workouts.forEach(workout => {
      bounds.extend(workout.coords);
      coords.push(workout.coords);

      // Create circle and store it
      const circle = L.circle(workout.coords, {
        color: '#00c46a',
        fillColor: '#00c46a',
        fillOpacity: 0.2,
        radius: 500,
        weight: 2,
      }).addTo(this.#map);

      this.#circles.push(circle); // Store it
    });

    this.#polyline = L.polyline(coords, {
      color: '#00c46a',
      weight: 3,
      opacity: 0.7,
      dashArray: '5, 5',
    }).addTo(this.#map);

    this.#map.fitBounds(bounds);
  }
}

const app = new App();
