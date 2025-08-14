import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let tasks = [];
const taskList = document.getElementById("taskList");
const input = document.getElementById("taskInput");
const totalCount = document.getElementById("totalCount");
const completedCount = document.getElementById("completedCount");
const pendingCount = document.getElementById("pendingCount");

async function loadTasks() {
  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .neq('task_status', 'deleted')
    .order('id', { ascending: true });

  if (error) {
    // console.error(error);
    // alert("Error loading tasks");
    console.error("Supabase error (loadTasks):", error);
    alert("Error loading tasks: " + error.message);
    return;
  }

  tasks = data.map(t => ({
    id: t.id,
    text: t.task_name,
    done: t.task_status === 'completed'
  }));

  renderTasks();
}

function renderTasks() {
  taskList.innerHTML = "";
  tasks.forEach((task, i) => {
    const li = document.createElement("li");

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = task.done;
    checkbox.onchange = () => toggleTaskStatus(i, checkbox.checked);

    const span = document.createElement("span");
    span.textContent = task.text;
    if (task.done) span.style.textDecoration = "line-through";

    const delBtn = document.createElement("button");
    delBtn.textContent = "Delete";
    delBtn.className = "delete-btn";
    delBtn.onclick = () => deleteTask(i);

    li.appendChild(checkbox);
    li.appendChild(span);
    li.appendChild(delBtn);
    taskList.appendChild(li);
  });
  updateStatus();
}

async function addTask() {
  if (!input.value.trim()) return alert("Enter a task");
  const taskText = input.value.trim();

  const { error } = await supabase
    .from('tasks')
    .insert([{ task_name: taskText, task_status: 'new' }]);

  if (error) {
    console.error(error);
    alert("Error adding task");
    return;
  }

  input.value = "";
}

async function toggleTaskStatus(index, isDone) {
  const newStatus = isDone ? 'completed' : 'new';

  const { error } = await supabase
    .from('tasks')
    .update({ task_status: newStatus })
    .eq('id', tasks[index].id);

  if (error) {
    console.error(error);
    alert("Error updating task");
    return;
  }
}

async function deleteTask(index) {
  const { error } = await supabase
    .from('tasks')
    .update({ task_status: 'deleted' })
    .eq('id', tasks[index].id);

  if (error) {
    console.error(error);
    alert("Error deleting task");
    return;
  }
}

function updateStatus() {
  totalCount.textContent = `Total: ${tasks.length}`;
  const completed = tasks.filter(t => t.done).length;
  completedCount.textContent = `Completed: ${completed}`;
  pendingCount.textContent = `Pending: ${tasks.length - completed}`;
}

function subscribeToTaskChanges() {
  supabase
    .channel('public:tasks')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'tasks' },
      (payload) => {
        const newTask = payload.new;

        if (payload.eventType === 'INSERT') {
          if (newTask.task_status !== 'deleted') {
            tasks.push({
              id: newTask.id,
              text: newTask.task_name,
              done: newTask.task_status === 'completed'
            });
            renderTasks();
          }
        }
        else if (payload.eventType === 'UPDATE') {
          const idx = tasks.findIndex(t => t.id === newTask.id);
          if (newTask.task_status === 'deleted') {
            if (idx !== -1) {
              tasks.splice(idx, 1);
              renderTasks();
            }
          } else {
            if (idx !== -1) {
              tasks[idx].text = newTask.task_name;
              tasks[idx].done = newTask.task_status === 'completed';
            } else {
              tasks.push({
                id: newTask.id,
                text: newTask.task_name,
                done: newTask.task_status === 'completed'
              });
            }
            renderTasks();
          }
        }
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        console.log("✅ Realtime listener active");
      }
    });
}

document.getElementById("themeToggle").onclick = () => {
  document.body.classList.toggle("dark");
  const mode = document.body.classList.contains("dark") ? "dark" : "light";
  localStorage.setItem("theme", mode);
  document.getElementById("themeToggle").textContent =
    mode === "dark" ? "☀️" : "🌙";
};

if (localStorage.getItem("theme") === "dark") {
  document.body.classList.add("dark");
  document.getElementById("themeToggle").textContent = "☀️";
}

document.getElementById("addBtn").onclick = addTask;
input.addEventListener("keypress", e => {
  if (e.key === "Enter") addTask();
});

loadTasks().then(() => {
  subscribeToTaskChanges();
});
